# SPECIALIST NLP Tools — SPECIALIST Lexicon 2026

Source: Lister Hill National Center for Biomedical Communications, National Library of Medicine, NIH, U.S. Department of Health and Human Services (United States Government product).
Release: SPECIALIST Lexicon 2026; incorporated into the official Lexical Tools 2026 release dated 2025-12-18. Acquisition date: 2026-12-03.
Official release: https://lhncbc.nlm.nih.gov/LSG/Projects/lexicon/current/web/release/2026.html
Terms: https://lhncbc.nlm.nih.gov/LSG/Projects/lexicon/current/web/termsAndConditions.html

Modifications: the importer reads all rows of inflVars.data; retains source EUI, surface, base and citation forms, numeric category and inflection codes; deduplicates identical records, separates source evidence and indexes by lowercased surface. The runtime overlay retains forms in the legacy or ESDB vocabulary (no automatic admission of biomedical terms). LEXICON is parsed to extract matching EUI syntactic frame fields; all selected fields are copied verbatim. No alteration of the source files. See scripts/build-linguistic-packs.py for the complete deterministic transformation. The research inputs remain available from the official release, pinned by SHA-256 in the source manifest. No proprietary rights are claimed over SPECIALIST data; no government endorsement is implied. TERMS.txt includes the full conditions.
