// SPDX-License-Identifier: AGPL-3.0-only
#include "llama.h"
#include "ggml-backend.h"

#include <algorithm>
#include <cstdint>
#include <memory>
#include <array>

#if defined(_WIN32)
#define WIN32_LEAN_AND_MEAN
#define NOMINMAX
#include <windows.h>
#include <cpuid.h>
#define REVER_API extern "C" __declspec(dllexport)
#else
#define REVER_API extern "C" __attribute__((visibility("default")))
#endif

namespace {
constexpr uint32_t context_size = 4096;
constexpr int32_t batch_size = 512;
constexpr int32_t review_batch_size = 12;
#if defined(_WIN32)
thread_local int open_status = 0;
#endif

struct Session {
    std::unique_ptr<llama_model, decltype(&llama_model_free)> model{nullptr, llama_model_free};
    std::unique_ptr<llama_context, decltype(&llama_free)> context{nullptr, llama_free};
    const llama_vocab * vocab = nullptr;
};

void log_message(ggml_log_level level, const char * message, void *) {
    if (level >= GGML_LOG_LEVEL_WARN) fputs(message, stderr);
}
}

#if defined(_WIN32)
REVER_API unsigned rever_windows_cpu_flags() {
    unsigned eax = 0, ebx = 0, ecx = 0, edx = 0;
    unsigned flags = 0;
    if (__get_cpuid(1, &eax, &ebx, &ecx, &edx)) {
        if (edx & (1u << 26)) flags |= 1u << 0; // SSE2
        if (ecx & (1u << 20)) flags |= 1u << 1; // SSE4.2
        if (ecx & (1u << 12)) flags |= 1u << 2; // FMA
        if (ecx & (1u << 29)) flags |= 1u << 3; // F16C
    }
    if (__get_cpuid_count(7, 0, &eax, &ebx, &ecx, &edx) && (ebx & (1u << 8))) flags |= 1u << 4; // BMI2
    if (IsProcessorFeaturePresent(PF_AVX_INSTRUCTIONS_AVAILABLE)) flags |= 1u << 5;
    if (IsProcessorFeaturePresent(PF_AVX2_INSTRUCTIONS_AVAILABLE)) flags |= 1u << 6;
    return flags;
}

REVER_API int rever_windows_open_status() {
    return open_status;
}
#endif

REVER_API Session * rever_open(const char * path, const char * backend_dir, int gpu_layers, int threads, bool vocab_only) {
    llama_log_set(log_message, nullptr);
#if defined(_WIN32)
    // Python explicitly selects and registers one trusted CPU DLL before model loading.
    (void) backend_dir;
    open_status = 1;
    if (!ggml_backend_dev_by_type(GGML_BACKEND_DEVICE_TYPE_CPU)) return nullptr;
#else
    ggml_backend_load_all_from_path(backend_dir);
#endif
    llama_backend_init();
    auto session = std::make_unique<Session>();
    auto model_params = llama_model_default_params();
    model_params.n_gpu_layers = gpu_layers;
    model_params.use_mmap = true;
    model_params.vocab_only = vocab_only;
#if defined(_WIN32)
    open_status = 2;
#endif
    session->model.reset(llama_model_load_from_file(path, model_params));
    if (!session->model) return nullptr;
    session->vocab = llama_model_get_vocab(session->model.get());
    if (vocab_only) {
#if defined(_WIN32)
        open_status = 0;
#endif
        return session.release();
    }

    auto params = llama_context_default_params();
    params.n_ctx = context_size;
    params.n_batch = batch_size;
    params.n_ubatch = batch_size;
    params.n_seq_max = 1 + review_batch_size;
    params.kv_unified = true;
    params.n_threads = threads;
    params.n_threads_batch = threads;
    params.type_k = GGML_TYPE_F16;
    params.type_v = GGML_TYPE_F16;
    params.flash_attn_type = LLAMA_FLASH_ATTN_TYPE_DISABLED;
#if defined(_WIN32)
    open_status = 3;
#endif
    session->context.reset(llama_init_from_model(session->model.get(), params));
    if (!session->context || llama_n_ctx(session->context.get()) != context_size) return nullptr;
#if defined(_WIN32)
    open_status = 0;
#endif
    return session.release();
}

REVER_API void rever_close(Session * session) {
    delete session;
}

REVER_API int rever_vocab_size(Session * session) {
    return llama_vocab_n_tokens(session->vocab);
}

REVER_API const char * rever_token_text(Session * session, int token) {
    return llama_vocab_get_text(session->vocab, token);
}

REVER_API int rever_encode(Session * session, const char * text, int size, llama_token * tokens,
                           int capacity, bool special) {
    return llama_tokenize(session->vocab, text, size, tokens, capacity, false, special);
}

REVER_API int rever_decode_text(Session * session, const llama_token * tokens, int count,
                                char * text, int capacity) {
    return llama_detokenize(session->vocab, tokens, count, text, capacity, true, false);
}

// Keep only the causal prefix. Input batches use sequence zero with automatic positions.
REVER_API bool rever_trim(Session * session, int keep) {
    auto memory = llama_get_memory(session->context.get());
    if (keep == 0) {
        llama_memory_clear(memory, false);
        return true;
    }
    return llama_memory_seq_rm(memory, 0, keep, -1);
}

REVER_API const float * rever_forward(Session * session, llama_token * tokens, int count) {
    if (count <= 0) return nullptr;
    auto ctx = session->context.get();
    for (int offset = 0; offset < count; offset += batch_size) {
        auto batch = llama_batch_get_one(tokens + offset, std::min(batch_size, count - offset));
        if (llama_decode(ctx, batch) != 0) return nullptr;
    }
    return llama_get_logits_ith(ctx, -1);
}

// A known common prefix is already present in sequence zero. Read each
// review's last logits in parallel, with independent causal attention.
REVER_API bool rever_margins(Session * session, const llama_token * tails, const int32_t * sizes,
                             int total, int shared, llama_token yes, llama_token no, float * out) {
    auto ctx = session->context.get();
    auto memory = llama_get_memory(ctx);
    auto batch = llama_batch_init(batch_size, 0, 1);
    std::array<int32_t, review_batch_size> checks{};
    bool success = true;
    for (int first = 0, offset = 0; first < total && success;) {
        batch.n_tokens = 0;
        int count = 0;
        for (; first + count < total && count < review_batch_size; ++count) {
            const int size = sizes[first + count];
            if (size <= 0 || size > batch_size) {
                success = false;
                break;
            }
            if (batch.n_tokens + size > batch_size) break;
            const llama_seq_id sequence = count + 1;
            if (shared) llama_memory_seq_cp(memory, 0, sequence, 0, shared);
            for (int position = 0; position < size; ++position) {
                const int i = batch.n_tokens++;
                batch.token[i] = tails[offset++];
                batch.pos[i] = shared + position;
                batch.n_seq_id[i] = 1;
                batch.seq_id[i][0] = sequence;
                batch.logits[i] = position + 1 == size;
            }
            checks[count] = batch.n_tokens - 1;
        }
        if (!success || llama_decode(ctx, batch) != 0) {
            success = false;
            break;
        }
        for (int row = 0; row < count; ++row) {
            const float * logits = llama_get_logits_ith(ctx, checks[row]);
            if (!logits) {
                success = false;
                break;
            }
            out[first + row] = logits[yes] - logits[no];
        }
        for (int row = 0; row < count; ++row) llama_memory_seq_rm(memory, row + 1, 0, -1);
        first += count;
    }
    llama_batch_free(batch);
    return success;
}
