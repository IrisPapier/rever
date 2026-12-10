# SPDX-License-Identifier: AGPL-3.0-only
"""Process peak resident memory in MiB."""
import sys


def peak_mib():
    if sys.platform == 'win32':
        import ctypes as c
        from ctypes import wintypes as w

        class Counters(c.Structure):
            _fields_ = [('cb', w.DWORD), ('pageFaultCount', w.DWORD)] + [
                (name, c.c_size_t) for name in (
                    'peakWorkingSetSize', 'workingSetSize', 'quotaPeakPagedPoolUsage',
                    'quotaPagedPoolUsage', 'quotaPeakNonPagedPoolUsage', 'quotaNonPagedPoolUsage',
                    'pagefileUsage', 'peakPagefileUsage'
                )
            ]

        kernel = c.WinDLL('kernel32', use_last_error=True)
        kernel.GetCurrentProcess.restype = w.HANDLE
        read = kernel.K32GetProcessMemoryInfo
        read.argtypes = [w.HANDLE, c.POINTER(Counters), w.DWORD]
        read.restype = w.BOOL
        counters = Counters()
        if not read(kernel.GetCurrentProcess(), c.byref(counters), c.sizeof(counters)):
            raise c.WinError(c.get_last_error())
        return counters.peakWorkingSetSize / 1048576

    import resource
    return resource.getrusage(resource.RUSAGE_SELF).ru_maxrss / (1048576 if sys.platform == 'darwin' else 1024)
