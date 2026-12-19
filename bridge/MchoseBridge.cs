using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

namespace MchoseBridge
{
    #region Win32 HID Interop
    static class HidNative
    {
        public const uint DIGCF_PRESENT = 0x00000002;
        public const uint DIGCF_DEVICEINTERFACE = 0x00000010;
        public const uint GENERIC_READ = 0x80000000;
        public const uint GENERIC_WRITE = 0x40000000;
        public const uint FILE_SHARE_READ = 0x00000001;
        public const uint FILE_SHARE_WRITE = 0x00000002;
        public const uint OPEN_EXISTING = 3;
        public const uint FILE_FLAG_OVERLAPPED = 0x40000000;
        public const uint ERROR_IO_PENDING = 997;
        public const uint WAIT_OBJECT_0 = 0x00000000;

        [StructLayout(LayoutKind.Sequential)]
        public struct SP_DEVICE_INTERFACE_DATA
        {
            public uint cbSize;
            public Guid InterfaceClassGuid;
            public uint Flags;
            public IntPtr Reserved;
        }

        [StructLayout(LayoutKind.Sequential)]
        public struct HIDP_CAPS
        {
            public ushort Usage;
            public ushort UsagePage;
            public ushort InputReportByteLength;
            public ushort OutputReportByteLength;
            public ushort FeatureReportByteLength;
            [MarshalAs(UnmanagedType.ByValArray, SizeConst = 17)]
            public ushort[] Reserved;
            public ushort NumberLinkCollectionNodes;
            public ushort NumberInputButtonCaps;
            public ushort NumberInputValueCaps;
            public ushort NumberInputDataIndices;
            public ushort NumberOutputButtonCaps;
            public ushort NumberOutputValueCaps;
            public ushort NumberOutputDataIndices;
            public ushort NumberFeatureButtonCaps;
            public ushort NumberFeatureValueCaps;
            public ushort NumberFeatureDataIndices;
        }

        [StructLayout(LayoutKind.Sequential)]
        public struct OVERLAPPED
        {
            public IntPtr Internal;
            public IntPtr InternalHigh;
            public uint Offset;
            public uint OffsetHigh;
            public IntPtr hEvent;
        }

        [DllImport("hid.dll", SetLastError = true)]
        public static extern void HidD_GetHidGuid(out Guid hidGuid);

        [DllImport("hid.dll", SetLastError = true)]
        public static extern bool HidD_GetPreparsedData(IntPtr hDevice, out IntPtr preparsedData);

        [DllImport("hid.dll", SetLastError = true)]
        public static extern bool HidD_FreePreparsedData(IntPtr preparsedData);

        [DllImport("hid.dll", SetLastError = true)]
        public static extern int HidP_GetCaps(IntPtr preparsedData, out HIDP_CAPS caps);

        [DllImport("hid.dll", SetLastError = true)]
        public static extern bool HidD_SetFeature(IntPtr hDevice, byte[] reportBuffer, uint reportBufferLength);

        [DllImport("hid.dll", SetLastError = true)]
        public static extern bool HidD_GetFeature(IntPtr hDevice, byte[] reportBuffer, uint reportBufferLength);

        [DllImport("setupapi.dll", CharSet = CharSet.Unicode, SetLastError = true)]
        public static extern IntPtr SetupDiGetClassDevs(ref Guid classGuid, string enumerator, IntPtr hwndParent, uint flags);

        [DllImport("setupapi.dll", SetLastError = true)]
        public static extern bool SetupDiEnumDeviceInterfaces(IntPtr deviceInfoSet, IntPtr deviceInfoData, ref Guid interfaceClassGuid, uint memberIndex, ref SP_DEVICE_INTERFACE_DATA deviceInterfaceData);

        [DllImport("setupapi.dll", CharSet = CharSet.Unicode, SetLastError = true)]
        public static extern bool SetupDiGetDeviceInterfaceDetail(IntPtr deviceInfoSet, ref SP_DEVICE_INTERFACE_DATA deviceInterfaceData, IntPtr deviceInterfaceDetailData, uint deviceInterfaceDetailDataSize, out uint requiredSize, IntPtr deviceInfoData);

        [DllImport("setupapi.dll", SetLastError = true)]
        public static extern bool SetupDiDestroyDeviceInfoList(IntPtr deviceInfoSet);

        [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
        public static extern IntPtr CreateFile(string lpFileName, uint dwDesiredAccess, uint dwShareMode, IntPtr lpSecurityAttributes, uint dwCreationDisposition, uint dwFlagsAndAttributes, IntPtr hTemplateFile);

        [DllImport("kernel32.dll", SetLastError = true)]
        public static extern bool WriteFile(IntPtr hFile, byte[] lpBuffer, uint nNumberOfBytesToWrite, out uint lpNumberOfBytesWritten, ref OVERLAPPED lpOverlapped);

        [DllImport("kernel32.dll", SetLastError = true)]
        public static extern bool ReadFile(IntPtr hFile, byte[] lpBuffer, uint nNumberOfBytesToRead, out uint lpNumberOfBytesRead, ref OVERLAPPED lpOverlapped);

        [DllImport("kernel32.dll", SetLastError = true)]
        public static extern bool GetOverlappedResult(IntPtr hFile, ref OVERLAPPED lpOverlapped, out uint lpNumberOfBytesTransferred, bool bWait);

        [DllImport("kernel32.dll", SetLastError = true)]
        public static extern bool CancelIo(IntPtr hFile);

        [DllImport("kernel32.dll", SetLastError = true)]
        public static extern IntPtr CreateEvent(IntPtr lpEventAttributes, bool bManualReset, bool bInitialState, string lpName);

        [DllImport("kernel32.dll", SetLastError = true)]
        public static extern uint WaitForSingleObject(IntPtr hHandle, uint dwMilliseconds);

        [DllImport("kernel32.dll", SetLastError = true)]
        public static extern bool CloseHandle(IntPtr hObject);
    }
    #endregion

    #region WASAPI COM Interop
    [ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")]
    class MMDeviceEnumeratorCom { }

    [Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IMMDeviceEnumerator
    {
        int EnumAudioEndpoints(int dataFlow, int dwStateMask, out IMMDeviceCollection ppDevices);
        int GetDefaultAudioEndpoint(int dataFlow, int role, out IMMDevice ppEndpoint);
    }

    [Guid("0BD7A1BE-7A1A-44DB-8397-CC5392387B5E"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IMMDeviceCollection
    {
        int GetCount(out uint pcDevices);
        int Item(uint nDevice, out IMMDevice ppDevice);
    }

    [Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IMMDevice
    {
        int Activate(ref Guid iid, int dwClsCtx, IntPtr pActivationParams, [MarshalAs(UnmanagedType.IUnknown)] out object ppInterface);
        int OpenPropertyStore(int stgmAccess, out IPropertyStore ppProperties);
        int GetId([MarshalAs(UnmanagedType.LPWStr)] out string ppstrId);
    }

    [Guid("886d8eeb-8cf2-4446-8d02-cdba1dbdcf99"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IPropertyStore
    {
        int GetCount(out uint cProps);
        int GetAt(uint iProp, out PROPERTYKEY pkey);
        int GetValue(ref PROPERTYKEY key, out PROPVARIANT pv);
    }

    [StructLayout(LayoutKind.Sequential)]
    struct PROPERTYKEY { public Guid fmtid; public uint pid; }

    [StructLayout(LayoutKind.Sequential)]
    struct PROPVARIANT { public ushort vt; public ushort r1, r2, r3; public IntPtr p; public IntPtr p2; }

    [Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IAudioEndpointVolume
    {
        int RegisterControlChangeNotify(IntPtr pNotify);
        int UnregisterControlChangeNotify(IntPtr pNotify);
        int GetChannelCount(out uint pnChannelCount);
        int SetMasterVolumeLevel(float fLevelDB, ref Guid pguidEventContext);
        int SetMasterVolumeLevelScalar(float fLevel, ref Guid pguidEventContext);
        int GetMasterVolumeLevel(out float pfLevelDB);
        int GetMasterVolumeLevelScalar(out float pfLevel);
        int SetChannelVolumeLevel(uint nChannel, float fLevelDB, ref Guid pguidEventContext);
        int SetChannelVolumeLevelScalar(uint nChannel, float fLevel, ref Guid pguidEventContext);
        int GetChannelVolumeLevel(uint nChannel, out float pfLevelDB);
        int GetChannelVolumeLevelScalar(uint nChannel, out float pfLevel);
        int SetMute([MarshalAs(UnmanagedType.Bool)] bool bMute, ref Guid pguidEventContext);
        int GetMute([MarshalAs(UnmanagedType.Bool)] out bool pbMute);
    }

    [Guid("C02216F6-8C67-4B5B-9D00-D008E73E0064"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
    interface IAudioMeterInformation
    {
        int GetPeakValue(out float pfPeak);
    }
    #endregion

    class MchoseHid
    {
        private const string VID_PID = "vid_291d&pid_385d";
        private const ushort USAGE_PAGE_STATUS = 0xFF90;
        private const ushort USAGE_PAGE_FEATURE = 0xFF22;
        private readonly object _lock = new object();
        private string _statusPath;
        private string _featurePath;

        public void RefreshPaths()
        {
            _statusPath = null;
            _featurePath = null;

            Guid hidGuid;
            HidNative.HidD_GetHidGuid(out hidGuid);
            IntPtr hDevInfo = HidNative.SetupDiGetClassDevs(ref hidGuid, null, IntPtr.Zero, HidNative.DIGCF_PRESENT | HidNative.DIGCF_DEVICEINTERFACE);
            if (hDevInfo == new IntPtr(-1)) return;

            try
            {
                var did = new HidNative.SP_DEVICE_INTERFACE_DATA();
                did.cbSize = (uint)Marshal.SizeOf(did);
                uint idx = 0;
                while (HidNative.SetupDiEnumDeviceInterfaces(hDevInfo, IntPtr.Zero, ref hidGuid, idx++, ref did))
                {
                    uint reqSize;
                    HidNative.SetupDiGetDeviceInterfaceDetail(hDevInfo, ref did, IntPtr.Zero, 0, out reqSize, IntPtr.Zero);
                    if (reqSize == 0) continue;

                    IntPtr detailBuf = Marshal.AllocHGlobal((int)reqSize);
                    try
                    {
                        Marshal.WriteInt32(detailBuf, IntPtr.Size == 8 ? 8 : 6);
                        if (!HidNative.SetupDiGetDeviceInterfaceDetail(hDevInfo, ref did, detailBuf, reqSize, out reqSize, IntPtr.Zero))
                            continue;

                        string path = Marshal.PtrToStringUni(new IntPtr(detailBuf.ToInt64() + 4));
                        if (path == null || path.ToLowerInvariant().IndexOf(VID_PID) < 0)
                            continue;

                        IntPtr h = HidNative.CreateFile(path, 0, HidNative.FILE_SHARE_READ | HidNative.FILE_SHARE_WRITE, IntPtr.Zero, HidNative.OPEN_EXISTING, 0, IntPtr.Zero);
                        if (h == new IntPtr(-1)) continue;
                        try
                        {
                            IntPtr pp;
                            if (HidNative.HidD_GetPreparsedData(h, out pp))
                            {
                                try
                                {
                                    HidNative.HIDP_CAPS caps;
                                    HidNative.HidP_GetCaps(pp, out caps);
                                    if (caps.UsagePage == USAGE_PAGE_STATUS && caps.OutputReportByteLength == 64 && caps.InputReportByteLength == 64)
                                    {
                                        _statusPath = path;
                                    }
                                    else if (caps.UsagePage == USAGE_PAGE_FEATURE && caps.FeatureReportByteLength == 64)
                                    {
                                        _featurePath = path;
                                    }
                                }
                                finally
                                {
                                    HidNative.HidD_FreePreparsedData(pp);
                                }
                            }
                        }
                        finally
                        {
                            HidNative.CloseHandle(h);
                        }
                    }
                    finally
                    {
                        Marshal.FreeHGlobal(detailBuf);
                    }
                }
            }
            finally
            {
                HidNative.SetupDiDestroyDeviceInfoList(hDevInfo);
            }
        }

        public bool DonglePresent
        {
            get { return !string.IsNullOrEmpty(_statusPath); }
        }

        private byte[] Transact(byte[] request, byte expectB0, byte expectB1, int timeoutMs)
        {
            lock (_lock)
            {
                if (string.IsNullOrEmpty(_statusPath))
                    RefreshPaths();
                if (string.IsNullOrEmpty(_statusPath))
                    return null;

                IntPtr h = HidNative.CreateFile(
                    _statusPath,
                    HidNative.GENERIC_READ | HidNative.GENERIC_WRITE,
                    HidNative.FILE_SHARE_READ | HidNative.FILE_SHARE_WRITE,
                    IntPtr.Zero,
                    HidNative.OPEN_EXISTING,
                    HidNative.FILE_FLAG_OVERLAPPED,
                    IntPtr.Zero);

                if (h == new IntPtr(-1))
                {
                    _statusPath = null;
                    return null;
                }

                IntPtr evWrite = HidNative.CreateEvent(IntPtr.Zero, true, false, null);
                IntPtr evRead = HidNative.CreateEvent(IntPtr.Zero, true, false, null);
                try
                {
                    var ovW = new HidNative.OVERLAPPED { hEvent = evWrite };
                    uint written;
                    bool wOk = HidNative.WriteFile(h, request, (uint)request.Length, out written, ref ovW);
                    if (!wOk)
                    {
                        if (Marshal.GetLastWin32Error() != HidNative.ERROR_IO_PENDING)
                        {
                            _statusPath = null;
                            return null;
                        }
                        if (HidNative.WaitForSingleObject(evWrite, (uint)timeoutMs) != HidNative.WAIT_OBJECT_0)
                        {
                            HidNative.CancelIo(h);
                            return null;
                        }
                        HidNative.GetOverlappedResult(h, ref ovW, out written, false);
                    }

                    DateTime deadline = DateTime.UtcNow.AddMilliseconds(timeoutMs);
                    while (DateTime.UtcNow < deadline)
                    {
                        int rem = (int)(deadline - DateTime.UtcNow).TotalMilliseconds;
                        if (rem <= 0) break;

                        byte[] resp = new byte[64];
                        var ovR = new HidNative.OVERLAPPED { hEvent = evRead };
                        uint read;
                        bool rOk = HidNative.ReadFile(h, resp, 64, out read, ref ovR);
                        if (!rOk)
                        {
                            if (Marshal.GetLastWin32Error() != HidNative.ERROR_IO_PENDING)
                                return null;
                            if (HidNative.WaitForSingleObject(evRead, (uint)rem) != HidNative.WAIT_OBJECT_0)
                            {
                                HidNative.CancelIo(h);
                                return null;
                            }
                            if (!HidNative.GetOverlappedResult(h, ref ovR, out read, false))
                                return null;
                        }

                        if (read >= 4 && resp[0] == expectB0 && resp[1] == expectB1)
                        {
                            return resp;
                        }
                    }
                    return null;
                }
                finally
                {
                    if (evWrite != IntPtr.Zero) HidNative.CloseHandle(evWrite);
                    if (evRead != IntPtr.Zero) HidNative.CloseHandle(evRead);
                    HidNative.CloseHandle(h);
                }
            }
        }

        public bool QueryBattery(out int level, out int state)
        {
            level = 0;
            state = 0;
            byte[] req = new byte[64];
            req[0] = 0x55;
            req[1] = 0x65;
            req[2] = 0x01;
            byte[] resp = Transact(req, 0x55, 0x65, 500);
            if (resp == null) return false;
            level = resp[2];
            state = resp[3];
            return true;
        }

        public bool QueryEq(out int eqMode)
        {
            eqMode = 0;
            byte[] req = new byte[64];
            req[0] = 0x55;
            req[1] = 0x11;
            byte[] resp = Transact(req, 0x55, 0x11, 500);
            if (resp == null) return false;
            eqMode = resp[2];
            return true;
        }

        public bool SetEq(int mode, out int confirmedMode)
        {
            confirmedMode = mode;
            byte[] req = new byte[64];
            req[0] = 0x55;
            req[1] = 0x21;
            req[2] = 0x01;
            req[3] = (byte)mode;

            lock (_lock)
            {
                if (string.IsNullOrEmpty(_statusPath))
                    RefreshPaths();
                if (string.IsNullOrEmpty(_statusPath))
                    return false;

                IntPtr h = HidNative.CreateFile(
                    _statusPath,
                    HidNative.GENERIC_READ | HidNative.GENERIC_WRITE,
                    HidNative.FILE_SHARE_READ | HidNative.FILE_SHARE_WRITE,
                    IntPtr.Zero,
                    HidNative.OPEN_EXISTING,
                    HidNative.FILE_FLAG_OVERLAPPED,
                    IntPtr.Zero);

                if (h == new IntPtr(-1))
                {
                    _statusPath = null;
                    return false;
                }

                IntPtr evWrite = HidNative.CreateEvent(IntPtr.Zero, true, false, null);
                try
                {
                    var ovW = new HidNative.OVERLAPPED { hEvent = evWrite };
                    uint written;
                    bool wOk = HidNative.WriteFile(h, req, 64, out written, ref ovW);
                    if (!wOk && Marshal.GetLastWin32Error() == HidNative.ERROR_IO_PENDING)
                    {
                        if (HidNative.WaitForSingleObject(evWrite, 500) != HidNative.WAIT_OBJECT_0)
                        {
                            HidNative.CancelIo(h);
                            return false;
                        }
                        HidNative.GetOverlappedResult(h, ref ovW, out written, false);
                    }
                }
                finally
                {
                    if (evWrite != IntPtr.Zero) HidNative.CloseHandle(evWrite);
                    HidNative.CloseHandle(h);
                }
            }

            Thread.Sleep(50);
            int actual;
            if (QueryEq(out actual))
            {
                confirmedMode = actual;
            }
            return true;
        }

        public void QueryFirmware(out string fwDongle, out string fwHeadset)
        {
            fwDongle = "";
            fwHeadset = "";
            lock (_lock)
            {
                if (string.IsNullOrEmpty(_featurePath))
                    RefreshPaths();
                if (string.IsNullOrEmpty(_featurePath))
                    return;

                IntPtr h = HidNative.CreateFile(
                    _featurePath,
                    HidNative.GENERIC_READ | HidNative.GENERIC_WRITE,
                    HidNative.FILE_SHARE_READ | HidNative.FILE_SHARE_WRITE,
                    IntPtr.Zero,
                    HidNative.OPEN_EXISTING,
                    0,
                    IntPtr.Zero);

                if (h == new IntPtr(-1)) return;
                try
                {
                    byte[] req = new byte[64];
                    req[0] = 0xAA;
                    req[1] = 0x01;
                    req[2] = 0x00;
                    if (!HidNative.HidD_SetFeature(h, req, 64)) return;

                    int[] delays = { 250, 450 };
                    foreach (int d in delays)
                    {
                        Thread.Sleep(d);
                        byte[] resp = new byte[64];
                        resp[0] = 0xAA;
                        if (HidNative.HidD_GetFeature(h, resp, 64) && resp[0] == 0xAA)
                        {
                            if (resp[8] != 0 || resp[9] != 0)
                                fwDongle = string.Format("v{0:00}.{1:00}", resp[8], resp[9]);
                            if (resp[10] != 0 || resp[11] != 0)
                                fwHeadset = string.Format("v{0:00}.{1:00}", resp[10], resp[11]);
                            if (!string.IsNullOrEmpty(fwDongle) || !string.IsNullOrEmpty(fwHeadset))
                                break;
                        }
                    }
                }
                catch { }
                finally
                {
                    HidNative.CloseHandle(h);
                }
            }
        }
    }

    class HidEntry
    {
        public string Path;
        public string VidPid;
        public ushort UsagePage;
        public ushort Usage;
        public ushort InputLen;
        public ushort OutputLen;
        public ushort FeatureLen;
    }

    static class HidScanner
    {
        public static string ExtractVidPid(string path)
        {
            if (string.IsNullOrEmpty(path)) return "";
            string lower = path.ToLowerInvariant();
            int vIdx = lower.IndexOf("vid_", StringComparison.Ordinal);
            int pIdx = lower.IndexOf("pid_", StringComparison.Ordinal);
            if (vIdx < 0 || pIdx < 0 || vIdx + 8 > lower.Length || pIdx + 8 > lower.Length)
                return "";
            return (lower.Substring(vIdx + 4, 4) + ":" + lower.Substring(pIdx + 4, 4)).ToUpperInvariant();
        }

        public static List<HidEntry> FindByVidPids(string[] lowerMatches)
        {
            var list = new List<HidEntry>();
            Guid hidGuid;
            HidNative.HidD_GetHidGuid(out hidGuid);
            IntPtr hDevInfo = HidNative.SetupDiGetClassDevs(ref hidGuid, null, IntPtr.Zero, HidNative.DIGCF_PRESENT | HidNative.DIGCF_DEVICEINTERFACE);
            if (hDevInfo == new IntPtr(-1)) return list;

            try
            {
                var did = new HidNative.SP_DEVICE_INTERFACE_DATA();
                did.cbSize = (uint)Marshal.SizeOf(did);
                uint idx = 0;
                while (HidNative.SetupDiEnumDeviceInterfaces(hDevInfo, IntPtr.Zero, ref hidGuid, idx++, ref did))
                {
                    uint reqSize;
                    HidNative.SetupDiGetDeviceInterfaceDetail(hDevInfo, ref did, IntPtr.Zero, 0, out reqSize, IntPtr.Zero);
                    if (reqSize == 0) continue;

                    IntPtr detailBuf = Marshal.AllocHGlobal((int)reqSize);
                    try
                    {
                        Marshal.WriteInt32(detailBuf, IntPtr.Size == 8 ? 8 : 6);
                        if (!HidNative.SetupDiGetDeviceInterfaceDetail(hDevInfo, ref did, detailBuf, reqSize, out reqSize, IntPtr.Zero))
                            continue;

                        string path = Marshal.PtrToStringUni(new IntPtr(detailBuf.ToInt64() + 4));
                        if (string.IsNullOrEmpty(path)) continue;
                        string lower = path.ToLowerInvariant();

                        bool matched = false;
                        for (int m = 0; m < lowerMatches.Length; m++)
                        {
                            if (lower.IndexOf(lowerMatches[m], StringComparison.Ordinal) >= 0)
                            {
                                matched = true;
                                break;
                            }
                        }
                        if (!matched) continue;

                        IntPtr h = HidNative.CreateFile(path, 0, HidNative.FILE_SHARE_READ | HidNative.FILE_SHARE_WRITE, IntPtr.Zero, HidNative.OPEN_EXISTING, 0, IntPtr.Zero);
                        if (h == new IntPtr(-1)) continue;
                        try
                        {
                            IntPtr pp;
                            if (HidNative.HidD_GetPreparsedData(h, out pp))
                            {
                                try
                                {
                                    HidNative.HIDP_CAPS caps;
                                    HidNative.HidP_GetCaps(pp, out caps);
                                    var entry = new HidEntry();
                                    entry.Path = path;
                                    entry.VidPid = ExtractVidPid(path);
                                    entry.UsagePage = caps.UsagePage;
                                    entry.Usage = caps.Usage;
                                    entry.InputLen = caps.InputReportByteLength;
                                    entry.OutputLen = caps.OutputReportByteLength;
                                    entry.FeatureLen = caps.FeatureReportByteLength;
                                    list.Add(entry);
                                }
                                finally
                                {
                                    HidNative.HidD_FreePreparsedData(pp);
                                }
                            }
                        }
                        finally
                        {
                            HidNative.CloseHandle(h);
                        }
                    }
                    finally
                    {
                        Marshal.FreeHGlobal(detailBuf);
                    }
                }
            }
            finally
            {
                HidNative.SetupDiDestroyDeviceInfoList(hDevInfo);
            }
            return list;
        }

        public static string ToHex(byte[] buf, int count)
        {
            if (buf == null || count <= 0) return "";
            int n = Math.Min(buf.Length, count);
            var sb = new StringBuilder(n * 3);
            for (int i = 0; i < n; i++)
            {
                if (i > 0) sb.Append(' ');
                sb.Append(buf[i].ToString("X2", CultureInfo.InvariantCulture));
            }
            return sb.ToString();
        }
    }

    class PeripheralStatus
    {
        public bool Present;
        public bool Connected;
        public bool Sleeping;
        public int Battery;
        public bool Charging;
        public int VoltageMv;
        public string VidPid = "";
        public string RawHex = "";
    }

    // Lamzu Atlantis OG (25A7:FA7C 2.4GHz / 25A7:FA7B wired) + CompX 3554:F5xx family
    class LamzuBatteryReader
    {
        private static readonly string[] MatchIds = new string[]
        {
            "vid_25a7&pid_fa7c",
            "vid_25a7&pid_fa7b",
            "vid_3554&pid_f50d",
            "vid_3554&pid_f50f",
            "vid_3554&pid_f510"
        };

        private bool _hasCache;
        private int _lastBattery;
        private bool _lastCharging;
        private int _lastVoltageMv;
        private string _lastVidPid = "";

        private static byte[] BuildBatteryQuery()
        {
            byte[] req = new byte[17];
            req[0] = 0x08;
            req[1] = 0x04;
            int sum = 0;
            for (int i = 0; i < 16; i++) sum += req[i];
            req[16] = (byte)((0x55 - sum) & 0xFF);
            return req;
        }

        private static bool TryParseBattery(byte[] resp, int len, out int pct, out bool charging, out int mv)
        {
            pct = 0;
            charging = false;
            mv = 0;
            if (resp == null || len < 17) return false;

            int offset = 0;
            // Some Windows stacks return report ID 0x08 or 0x09 at index 0
            if ((resp[0] == 0x08 || resp[0] == 0x09) && resp[1] == 0x04)
            {
                offset = 0;
            }
            else if (len >= 18 && (resp[1] == 0x08 || resp[1] == 0x09) && resp[2] == 0x04)
            {
                offset = 1;
            }
            else
            {
                return false;
            }

            int sum = 0;
            for (int i = 0; i < 17; i++) sum = (sum + resp[offset + i]) & 0xFF;
            if (sum != 0x55) return false;

            int level = resp[offset + 6];
            if (level < 0 || level > 100) return false;

            pct = level;
            charging = (resp[offset + 7] == 1);
            mv = (resp[offset + 8] << 8) | resp[offset + 9];
            return true;
        }

        private static byte[] ReadInputOverlapped(IntPtr h, int readLen, int timeoutMs, out int bytesRead)
        {
            bytesRead = 0;
            IntPtr evRead = HidNative.CreateEvent(IntPtr.Zero, true, false, null);
            try
            {
                DateTime deadline = DateTime.UtcNow.AddMilliseconds(timeoutMs);
                while (DateTime.UtcNow < deadline)
                {
                    int rem = (int)(deadline - DateTime.UtcNow).TotalMilliseconds;
                    if (rem <= 0) break;

                    byte[] resp = new byte[readLen];
                    var ovR = new HidNative.OVERLAPPED { hEvent = evRead };
                    uint read;
                    bool rOk = HidNative.ReadFile(h, resp, (uint)readLen, out read, ref ovR);
                    if (!rOk)
                    {
                        if (Marshal.GetLastWin32Error() != HidNative.ERROR_IO_PENDING)
                            return null;
                        if (HidNative.WaitForSingleObject(evRead, (uint)rem) != HidNative.WAIT_OBJECT_0)
                        {
                            HidNative.CancelIo(h);
                            return null;
                        }
                        if (!HidNative.GetOverlappedResult(h, ref ovR, out read, false))
                            return null;
                    }

                    if (read >= 17 && (resp[0] == 0x08 || resp[0] == 0x09) && resp[1] == 0x04)
                    {
                        bytesRead = (int)read;
                        return resp;
                    }
                }
                return null;
            }
            finally
            {
                if (evRead != IntPtr.Zero) HidNative.CloseHandle(evRead);
            }
        }

        private static bool QueryEntry(HidEntry entry, out int pct, out bool charging, out int mv, out string rawHex)
        {
            pct = 0;
            charging = false;
            mv = 0;
            rawHex = "";

            IntPtr h = HidNative.CreateFile(
                entry.Path,
                HidNative.GENERIC_READ | HidNative.GENERIC_WRITE,
                HidNative.FILE_SHARE_READ | HidNative.FILE_SHARE_WRITE,
                IntPtr.Zero,
                HidNative.OPEN_EXISTING,
                HidNative.FILE_FLAG_OVERLAPPED,
                IntPtr.Zero);

            if (h == new IntPtr(-1)) return false;

            try
            {
                byte[] query = BuildBatteryQuery();

                // Method 1: Output report WriteFile + Input report ReadFile
                if (entry.OutputLen >= 17 && entry.InputLen >= 17)
                {
                    byte[] outBuf = new byte[entry.OutputLen];
                    Array.Copy(query, outBuf, 17);
                    IntPtr evWrite = HidNative.CreateEvent(IntPtr.Zero, true, false, null);
                    try
                    {
                        var ovW = new HidNative.OVERLAPPED { hEvent = evWrite };
                        uint written;
                        bool wOk = HidNative.WriteFile(h, outBuf, (uint)outBuf.Length, out written, ref ovW);
                        if (!wOk && Marshal.GetLastWin32Error() == HidNative.ERROR_IO_PENDING)
                        {
                            if (HidNative.WaitForSingleObject(evWrite, 250) == HidNative.WAIT_OBJECT_0)
                                HidNative.GetOverlappedResult(h, ref ovW, out written, false);
                            else
                                HidNative.CancelIo(h);
                        }
                    }
                    finally
                    {
                        if (evWrite != IntPtr.Zero) HidNative.CloseHandle(evWrite);
                    }

                    int readLen;
                    byte[] resp = ReadInputOverlapped(h, entry.InputLen, 260, out readLen);
                    if (resp != null)
                    {
                        rawHex = HidScanner.ToHex(resp, Math.Min(readLen, 17));
                        if (TryParseBattery(resp, readLen, out pct, out charging, out mv))
                            return true;
                    }
                }

                // Method 2: Split Feature 0x08 -> Input 0x09 or Feature 0x08 readback (used by 25A7:FA7C)
                if (entry.FeatureLen >= 17)
                {
                    byte[] featBuf = new byte[entry.FeatureLen];
                    Array.Copy(query, featBuf, 17);
                    if (HidNative.HidD_SetFeature(h, featBuf, (uint)featBuf.Length))
                    {
                        if (entry.InputLen >= 17)
                        {
                            int readLen;
                            byte[] resp = ReadInputOverlapped(h, entry.InputLen, 260, out readLen);
                            if (resp != null)
                            {
                                rawHex = HidScanner.ToHex(resp, Math.Min(readLen, 17));
                                if (TryParseBattery(resp, readLen, out pct, out charging, out mv))
                                    return true;
                            }
                        }

                        Thread.Sleep(35);
                        byte[] getBuf = new byte[entry.FeatureLen];
                        getBuf[0] = 0x08;
                        if (HidNative.HidD_GetFeature(h, getBuf, (uint)getBuf.Length))
                        {
                            rawHex = HidScanner.ToHex(getBuf, Math.Min(getBuf.Length, 17));
                            if (TryParseBattery(getBuf, getBuf.Length, out pct, out charging, out mv))
                                return true;
                        }
                    }
                }
            }
            catch { }
            finally
            {
                HidNative.CloseHandle(h);
            }
            return false;
        }

        // For Windows split-collection dongles (e.g. 25A7:FA7C): Feature 0x08 on one collection, Input 0x09 on sibling
        private static bool QuerySplitPair(HidEntry featEntry, HidEntry inEntry, out int pct, out bool charging, out int mv, out string rawHex)
        {
            pct = 0;
            charging = false;
            mv = 0;
            rawHex = "";

            IntPtr hIn = HidNative.CreateFile(
                inEntry.Path,
                HidNative.GENERIC_READ,
                HidNative.FILE_SHARE_READ | HidNative.FILE_SHARE_WRITE,
                IntPtr.Zero,
                HidNative.OPEN_EXISTING,
                HidNative.FILE_FLAG_OVERLAPPED,
                IntPtr.Zero);

            if (hIn == new IntPtr(-1)) return false;

            IntPtr hFeat = HidNative.CreateFile(
                featEntry.Path,
                HidNative.GENERIC_READ | HidNative.GENERIC_WRITE,
                HidNative.FILE_SHARE_READ | HidNative.FILE_SHARE_WRITE,
                IntPtr.Zero,
                HidNative.OPEN_EXISTING,
                0,
                IntPtr.Zero);

            if (hFeat == new IntPtr(-1))
            {
                HidNative.CloseHandle(hIn);
                return false;
            }

            try
            {
                byte[] query = BuildBatteryQuery();
                byte[] featBuf = new byte[featEntry.FeatureLen];
                Array.Copy(query, featBuf, 17);
                if (!HidNative.HidD_SetFeature(hFeat, featBuf, (uint)featBuf.Length))
                    return false;

                int readLen;
                byte[] resp = ReadInputOverlapped(hIn, inEntry.InputLen, 320, out readLen);
                if (resp != null)
                {
                    rawHex = HidScanner.ToHex(resp, Math.Min(readLen, 17));
                    if (TryParseBattery(resp, readLen, out pct, out charging, out mv))
                        return true;
                }
            }
            catch { }
            finally
            {
                HidNative.CloseHandle(hFeat);
                HidNative.CloseHandle(hIn);
            }
            return false;
        }

        public PeripheralStatus Read()
        {
            var st = new PeripheralStatus();
            var entries = HidScanner.FindByVidPids(MatchIds);
            if (entries.Count == 0)
            {
                _hasCache = false;
                return st;
            }

            st.Present = true;
            st.VidPid = entries[0].VidPid;

            // Prioritize vendor control collection 0xFF02:0x0002, then any vendor collection with 17+ byte reports
            var candidates = new List<HidEntry>();
            foreach (var e in entries)
            {
                if (e.UsagePage == 0xFF02 && e.Usage == 0x0002 && (e.OutputLen >= 17 || e.FeatureLen >= 17))
                    candidates.Add(e);
            }
            foreach (var e in entries)
            {
                if (candidates.Contains(e)) continue;
                if (e.UsagePage >= 0xFF00 && (e.OutputLen >= 17 || e.FeatureLen >= 17))
                    candidates.Add(e);
            }

            foreach (var c in candidates)
            {
                int pct, mv;
                bool chg;
                string raw;
                if (QueryEntry(c, out pct, out chg, out mv, out raw))
                {
                    st.Connected = true;
                    st.Sleeping = false;
                    st.Battery = pct;
                    st.Charging = chg || c.VidPid.EndsWith(":FA7B") || c.VidPid.EndsWith(":F50F");
                    st.VoltageMv = mv;
                    st.VidPid = c.VidPid;
                    st.RawHex = raw;

                    _hasCache = true;
                    _lastBattery = st.Battery;
                    _lastCharging = st.Charging;
                    _lastVoltageMv = st.VoltageMv;
                    _lastVidPid = st.VidPid;
                    return st;
                }
                if (string.IsNullOrEmpty(st.RawHex) && !string.IsNullOrEmpty(raw))
                {
                    st.RawHex = raw;
                }
            }

            // Fallback: try split Feature 0x08 -> sibling Input 0x09 on same VID:PID (25A7:FA7C)
            var featEntries = new List<HidEntry>();
            var inEntries = new List<HidEntry>();
            foreach (var e in entries)
            {
                if (e.UsagePage >= 0xFF00 && e.FeatureLen >= 17) featEntries.Add(e);
                if (e.UsagePage >= 0xFF00 && e.InputLen >= 17) inEntries.Add(e);
            }
            foreach (var fe in featEntries)
            {
                foreach (var ie in inEntries)
                {
                    if (fe.Path == ie.Path || fe.VidPid != ie.VidPid) continue;
                    int pct, mv;
                    bool chg;
                    string raw;
                    if (QuerySplitPair(fe, ie, out pct, out chg, out mv, out raw))
                    {
                        st.Connected = true;
                        st.Sleeping = false;
                        st.Battery = pct;
                        st.Charging = chg || fe.VidPid.EndsWith(":FA7B") || fe.VidPid.EndsWith(":F50F");
                        st.VoltageMv = mv;
                        st.VidPid = fe.VidPid;
                        st.RawHex = raw;

                        _hasCache = true;
                        _lastBattery = st.Battery;
                        _lastCharging = st.Charging;
                        _lastVoltageMv = st.VoltageMv;
                        _lastVidPid = st.VidPid;
                        return st;
                    }
                    if (string.IsNullOrEmpty(st.RawHex) && !string.IsNullOrEmpty(raw))
                    {
                        st.RawHex = raw;
                    }
                }
            }

            if (_hasCache)
            {
                st.Connected = true;
                st.Sleeping = true;
                st.Battery = _lastBattery;
                st.Charging = false;
                st.VoltageMv = _lastVoltageMv;
                st.VidPid = _lastVidPid;
            }
            return st;
        }
    }

    // Epomaker TH80 Pro (ROYUAN 3151:4011 2.4GHz receiver, 64-byte feature report 0xF7)
    class EpomakerBatteryReader
    {
        private static readonly string[] MatchIds = new string[]
        {
            "vid_3151&pid_4011",
            "vid_3151&pid_4010"
        };

        private bool _hasCache;
        private int _lastBattery;
        private string _lastVidPid = "";

        private static bool QueryStatusF7(HidEntry entry, out bool kbOnline, out int kbBat, out int devType, out string rawHex)
        {
            kbOnline = false;
            kbBat = 0;
            devType = 0;
            rawHex = "";

            if (entry.FeatureLen < 64) return false;

            IntPtr h = HidNative.CreateFile(
                entry.Path,
                HidNative.GENERIC_READ | HidNative.GENERIC_WRITE,
                HidNative.FILE_SHARE_READ | HidNative.FILE_SHARE_WRITE,
                IntPtr.Zero,
                HidNative.OPEN_EXISTING,
                0,
                IntPtr.Zero);

            if (h == new IntPtr(-1)) return false;

            try
            {
                int bufLen = entry.FeatureLen;
                int off = (bufLen >= 65) ? 1 : 0;

                byte[] req = new byte[bufLen];
                req[0] = 0x00;
                req[off] = 0xF7;

                if (!HidNative.HidD_SetFeature(h, req, (uint)bufLen))
                    return false;

                Thread.Sleep(30);

                byte[] resp = new byte[bufLen];
                resp[0] = 0x00;
                if (!HidNative.HidD_GetFeature(h, resp, (uint)bufLen))
                    return false;

                rawHex = HidScanner.ToHex(resp, Math.Min(bufLen, 12));

                // ROYUAN 0xF7 response layout (relative to payload start `off`):
                // [0] = ack/ready, [1] = keyboard battery %, [2] = mouse battery %,
                // [3] = keyboard online when 0, [4] = mouse online when 0,
                // [5] = relay ready when 1, [6] = type (1=kb, 2=mouse, 3=both)
                int rawKbBat = resp[off + 1];
                int rawKbOffline = resp[off + 3];
                devType = resp[off + 6];

                if (rawKbOffline == 0 && rawKbBat > 0 && rawKbBat <= 100)
                {
                    kbOnline = true;
                    kbBat = rawKbBat;
                    return true;
                }

                // Some firmware echoes 0 when offline / asleep
                if (rawKbBat >= 0 && rawKbBat <= 100)
                {
                    kbOnline = false;
                    kbBat = rawKbBat;
                    return true;
                }
            }
            catch { }
            finally
            {
                HidNative.CloseHandle(h);
            }
            return false;
        }

        public PeripheralStatus Read()
        {
            var st = new PeripheralStatus();
            var entries = HidScanner.FindByVidPids(MatchIds);
            if (entries.Count == 0)
            {
                _hasCache = false;
                return st;
            }

            st.Present = true;
            st.VidPid = entries[0].VidPid;

            // Collect vendor feature collections (>= 64 bytes). User may have multiple 3151:4011 dongles.
            var candidates = new List<HidEntry>();
            foreach (var e in entries)
            {
                if (e.UsagePage >= 0xFF00 && e.FeatureLen >= 64)
                    candidates.Add(e);
            }

            foreach (var c in candidates)
            {
                bool kbOnline;
                int kbBat, devType;
                string raw;
                if (QueryStatusF7(c, out kbOnline, out kbBat, out devType, out raw))
                {
                    if (string.IsNullOrEmpty(st.RawHex) && !string.IsNullOrEmpty(raw))
                        st.RawHex = raw;

                    // Pick the receiver reporting an online keyboard with a valid battery percentage
                    if (kbOnline && kbBat > 0 && kbBat <= 100)
                    {
                        st.Connected = true;
                        st.Sleeping = false;
                        st.Battery = kbBat;
                        st.Charging = c.VidPid.EndsWith(":4010");
                        st.VidPid = c.VidPid;
                        st.RawHex = raw;

                        _hasCache = true;
                        _lastBattery = kbBat;
                        _lastVidPid = c.VidPid;
                        return st;
                    }
                }
            }

            if (_hasCache)
            {
                st.Connected = true;
                st.Sleeping = true;
                st.Battery = _lastBattery;
                st.Charging = false;
                st.VidPid = _lastVidPid;
            }
            return st;
        }
    }


    class AudioController
    {
        private static readonly PROPERTYKEY PKEY_Device_FriendlyName = new PROPERTYKEY
        {
            fmtid = new Guid("a45c254e-df1c-4efd-8020-67d146a850e0"),
            pid = 14
        };

        private static IMMDevice FindMchoseEndpoint(int dataFlow)
        {
            try
            {
                var enumerator = (IMMDeviceEnumerator)(new MMDeviceEnumeratorCom());
                IMMDeviceCollection col;
                enumerator.EnumAudioEndpoints(dataFlow, 1, out col); // DEVICE_STATE_ACTIVE = 1
                uint count;
                col.GetCount(out count);
                for (uint i = 0; i < count; i++)
                {
                    IMMDevice dev;
                    col.Item(i, out dev);
                    IPropertyStore ps;
                    dev.OpenPropertyStore(0, out ps);
                    var key = PKEY_Device_FriendlyName;
                    PROPVARIANT pv;
                    ps.GetValue(ref key, out pv);
                    string name = pv.p != IntPtr.Zero ? Marshal.PtrToStringUni(pv.p) : null;
                    if (name != null && name.IndexOf("MCHOSE", StringComparison.OrdinalIgnoreCase) >= 0)
                    {
                        return dev;
                    }
                }
            }
            catch { }
            return null;
        }

        private static IAudioEndpointVolume GetEndpointVolume(int dataFlow)
        {
            var dev = FindMchoseEndpoint(dataFlow);
            if (dev == null) return null;
            Guid iid = typeof(IAudioEndpointVolume).GUID;
            object obj;
            dev.Activate(ref iid, 23, IntPtr.Zero, out obj);
            return obj as IAudioEndpointVolume;
        }

        private static IAudioMeterInformation GetMeter(int dataFlow)
        {
            var dev = FindMchoseEndpoint(dataFlow);
            if (dev == null) return null;
            Guid iid = typeof(IAudioMeterInformation).GUID;
            object obj;
            dev.Activate(ref iid, 23, IntPtr.Zero, out obj);
            return obj as IAudioMeterInformation;
        }

        public static void ReadAudioState(out bool spkFound, out int spkVol, out bool spkMuted, out bool micFound, out int micVol, out bool micMuted, out float micPeak)
        {
            spkFound = false; spkVol = 0; spkMuted = false;
            micFound = false; micVol = 0; micMuted = false; micPeak = 0f;

            try
            {
                var spk = GetEndpointVolume(0); // eRender
                if (spk != null)
                {
                    float scalar;
                    bool muted;
                    spk.GetMasterVolumeLevelScalar(out scalar);
                    spk.GetMute(out muted);
                    spkFound = true;
                    spkVol = (int)Math.Round(scalar * 100f);
                    spkMuted = muted;
                }
            }
            catch { }

            try
            {
                var mic = GetEndpointVolume(1); // eCapture
                if (mic != null)
                {
                    float scalar;
                    bool muted;
                    mic.GetMasterVolumeLevelScalar(out scalar);
                    mic.GetMute(out muted);
                    micFound = true;
                    micVol = (int)Math.Round(scalar * 100f);
                    micMuted = muted;
                }
                var meter = GetMeter(1);
                if (meter != null)
                {
                    meter.GetPeakValue(out micPeak);
                }
            }
            catch { }
        }

        public static bool SetVolume(int dataFlow, int percent)
        {
            try
            {
                var ep = GetEndpointVolume(dataFlow);
                if (ep == null) return false;
                float clamped = Math.Max(0f, Math.Min(1f, percent / 100f));
                Guid ctx = Guid.Empty;
                ep.SetMasterVolumeLevelScalar(clamped, ref ctx);
                return true;
            }
            catch { return false; }
        }

        public static bool SetMute(int dataFlow, bool muted)
        {
            try
            {
                var ep = GetEndpointVolume(dataFlow);
                if (ep == null) return false;
                Guid ctx = Guid.Empty;
                ep.SetMute(muted, ref ctx);
                return true;
            }
            catch { return false; }
        }
    }

    class Program
    {
        private static string ExtractString(string json, string key)
        {
            string pattern = "\"" + key + "\"";
            int idx = json.IndexOf(pattern, StringComparison.Ordinal);
            if (idx < 0) return null;
            int colon = json.IndexOf(':', idx + pattern.Length);
            if (colon < 0) return null;
            int q1 = json.IndexOf('"', colon + 1);
            if (q1 < 0) return null;
            int q2 = json.IndexOf('"', q1 + 1);
            if (q2 < 0) return null;
            return json.Substring(q1 + 1, q2 - q1 - 1);
        }

        private static int ExtractInt(string json, string key, int defVal)
        {
            string pattern = "\"" + key + "\"";
            int idx = json.IndexOf(pattern, StringComparison.Ordinal);
            if (idx < 0) return defVal;
            int colon = json.IndexOf(':', idx + pattern.Length);
            if (colon < 0) return defVal;
            int i = colon + 1;
            while (i < json.Length && (json[i] == ' ' || json[i] == '\t')) i++;
            int start = i;
            if (i < json.Length && json[i] == '-') i++;
            while (i < json.Length && char.IsDigit(json[i])) i++;
            int val;
            if (int.TryParse(json.Substring(start, i - start), out val)) return val;
            return defVal;
        }

        private static bool ExtractBool(string json, string key, bool defVal)
        {
            string pattern = "\"" + key + "\"";
            int idx = json.IndexOf(pattern, StringComparison.Ordinal);
            if (idx < 0) return defVal;
            int colon = json.IndexOf(':', idx + pattern.Length);
            if (colon < 0) return defVal;
            string rest = json.Substring(colon + 1).TrimStart();
            if (rest.StartsWith("true", StringComparison.OrdinalIgnoreCase)) return true;
            if (rest.StartsWith("false", StringComparison.OrdinalIgnoreCase)) return false;
            return defVal;
        }

        private static string Esc(string s)
        {
            if (string.IsNullOrEmpty(s)) return "";
            return s.Replace("\\", "\\\\").Replace("\"", "\\\"");
        }

        private static string FormatPeripheralJson(PeripheralStatus st)
        {
            return string.Format(
                CultureInfo.InvariantCulture,
                "{{\"present\":{0},\"connected\":{1},\"sleeping\":{2},\"battery\":{3},\"charging\":{4},\"voltageMv\":{5},\"vidPid\":\"{6}\"}}",
                st.Present ? "true" : "false",
                st.Connected ? "true" : "false",
                st.Sleeping ? "true" : "false",
                st.Battery,
                st.Charging ? "true" : "false",
                st.VoltageMv,
                Esc(st.VidPid));
        }

        private static string BuildDiagJson(LamzuBatteryReader lamzu, EpomakerBatteryReader epomaker)
        {
            var ids = new string[]
            {
                "vid_291d&pid_385d",
                "vid_25a7&pid_fa7c",
                "vid_25a7&pid_fa7b",
                "vid_3554&pid_f50d",
                "vid_3554&pid_f50f",
                "vid_3554&pid_f510",
                "vid_3151&pid_4011",
                "vid_3151&pid_4010"
            };
            var entries = HidScanner.FindByVidPids(ids);
            var sb = new StringBuilder();
            sb.Append("[");
            for (int i = 0; i < entries.Count; i++)
            {
                var e = entries[i];
                if (i > 0) sb.Append(",");
                sb.Append(string.Format(
                    CultureInfo.InvariantCulture,
                    "{{\"vidPid\":\"{0}\",\"usagePage\":\"0x{1:X4}\",\"usage\":\"0x{2:X4}\",\"in\":{3},\"out\":{4},\"feat\":{5}}}",
                    Esc(e.VidPid), e.UsagePage, e.Usage, e.InputLen, e.OutputLen, e.FeatureLen));
            }
            sb.Append("]");

            var mouseSt = lamzu.Read();
            var kbSt = epomaker.Read();
            return string.Format(
                CultureInfo.InvariantCulture,
                "{{\"interfaces\":{0},\"mouseRaw\":\"{1}\",\"mouseBattery\":{2},\"mouseConnected\":{3},\"keyboardRaw\":\"{4}\",\"keyboardBattery\":{5},\"keyboardConnected\":{6}}}",
                sb.ToString(),
                Esc(mouseSt.RawHex),
                mouseSt.Battery,
                mouseSt.Connected ? "true" : "false",
                Esc(kbSt.RawHex),
                kbSt.Battery,
                kbSt.Connected ? "true" : "false");
        }

        [STAThread]
        static void Main(string[] args)
        {
            Console.InputEncoding = Encoding.UTF8;
            Console.OutputEncoding = Encoding.UTF8;

            var hid = new MchoseHid();
            hid.RefreshPaths();

            var lamzu = new LamzuBatteryReader();
            var epomaker = new EpomakerBatteryReader();
            PeripheralStatus cachedMouse = new PeripheralStatus();
            PeripheralStatus cachedKeyboard = new PeripheralStatus();
            DateTime lastPeripheralPoll = DateTime.MinValue;

            int lastEq = 0;
            string cachedFwDongle = "";
            string cachedFwHeadset = "";
            bool fwQueried = false;

            string line;
            while ((line = Console.ReadLine()) != null)
            {
                line = line.Trim();
                if (line.Length == 0) continue;

                int reqId = ExtractInt(line, "id", 0);
                string cmd = ExtractString(line, "cmd") ?? "";

                try
                {
                    if (cmd == "status")
                    {
                        bool force = ExtractBool(line, "force", false);
                        hid.RefreshPaths();
                        int bat = 0, batState = 0, eq = lastEq;
                        bool batOk = false;
                        if (hid.DonglePresent)
                        {
                            batOk = hid.QueryBattery(out bat, out batState);
                            int qEq;
                            if (hid.QueryEq(out qEq))
                            {
                                eq = qEq;
                                lastEq = qEq;
                            }
                            if (batOk && !fwQueried)
                            {
                                hid.QueryFirmware(out cachedFwDongle, out cachedFwHeadset);
                                fwQueried = true;
                            }
                        }
                        else
                        {
                            fwQueried = false;
                        }

                        if (force || (DateTime.UtcNow - lastPeripheralPoll).TotalSeconds >= 10.0)
                        {
                            cachedMouse = lamzu.Read();
                            cachedKeyboard = epomaker.Read();
                            lastPeripheralPoll = DateTime.UtcNow;
                        }

                        bool spkFound, spkMuted, micFound, micMuted;
                        int spkVol, micVol;
                        float micPeak;
                        AudioController.ReadAudioState(out spkFound, out spkVol, out spkMuted, out micFound, out micVol, out micMuted, out micPeak);

                        string json = string.Format(
                            CultureInfo.InvariantCulture,
                            "{{\"id\":{0},\"ok\":true,\"donglePresent\":{1},\"connected\":{2},\"battery\":{3},\"batteryState\":{4},\"eqMode\":{5},\"fwDongle\":\"{6}\",\"fwHeadset\":\"{7}\",\"speakerFound\":{8},\"speakerVolume\":{9},\"speakerMuted\":{10},\"micFound\":{11},\"micVolume\":{12},\"micMuted\":{13},\"micPeak\":{14:0.000},\"mouse\":{15},\"keyboard\":{16}}}",
                            reqId,
                            hid.DonglePresent ? "true" : "false",
                            batOk ? "true" : "false",
                            bat,
                            batState,
                            eq,
                            Esc(cachedFwDongle),
                            Esc(cachedFwHeadset),
                            spkFound ? "true" : "false",
                            spkVol,
                            spkMuted ? "true" : "false",
                            micFound ? "true" : "false",
                            micVol,
                            micMuted ? "true" : "false",
                            micPeak,
                            FormatPeripheralJson(cachedMouse),
                            FormatPeripheralJson(cachedKeyboard));
                        Console.WriteLine(json);
                    }
                    else if (cmd == "diag")
                    {
                        string diag = BuildDiagJson(lamzu, epomaker);
                        Console.WriteLine(string.Format(CultureInfo.InvariantCulture, "{{\"id\":{0},\"ok\":true,\"diag\":{1}}}", reqId, diag));
                    }
                    else if (cmd == "meter")
                    {
                        bool spkFound, spkMuted, micFound, micMuted;
                        int spkVol, micVol;
                        float micPeak;
                        AudioController.ReadAudioState(out spkFound, out spkVol, out spkMuted, out micFound, out micVol, out micMuted, out micPeak);

                        string json = string.Format(
                            CultureInfo.InvariantCulture,
                            "{{\"id\":{0},\"ok\":true,\"speakerFound\":{1},\"speakerVolume\":{2},\"speakerMuted\":{3},\"micFound\":{4},\"micVolume\":{5},\"micMuted\":{6},\"micPeak\":{7:0.000}}}",
                            reqId,
                            spkFound ? "true" : "false",
                            spkVol,
                            spkMuted ? "true" : "false",
                            micFound ? "true" : "false",
                            micVol,
                            micMuted ? "true" : "false",
                            micPeak);
                        Console.WriteLine(json);
                    }
                    else if (cmd == "setEq")
                    {
                        int mode = ExtractInt(line, "mode", 0);
                        int confirmed;
                        bool ok = hid.SetEq(mode, out confirmed);
                        if (ok) lastEq = confirmed;
                        Console.WriteLine(string.Format("{{\"id\":{0},\"ok\":{1},\"eqMode\":{2}}}", reqId, ok ? "true" : "false", confirmed));
                    }
                    else if (cmd == "setSpeakerVolume")
                    {
                        int val = ExtractInt(line, "value", 50);
                        bool ok = AudioController.SetVolume(0, val);
                        Console.WriteLine(string.Format("{{\"id\":{0},\"ok\":{1}}}", reqId, ok ? "true" : "false"));
                    }
                    else if (cmd == "setSpeakerMute")
                    {
                        bool muted = ExtractBool(line, "muted", false);
                        bool ok = AudioController.SetMute(0, muted);
                        Console.WriteLine(string.Format("{{\"id\":{0},\"ok\":{1}}}", reqId, ok ? "true" : "false"));
                    }
                    else if (cmd == "setMicVolume")
                    {
                        int val = ExtractInt(line, "value", 80);
                        bool ok = AudioController.SetVolume(1, val);
                        Console.WriteLine(string.Format("{{\"id\":{0},\"ok\":{1}}}", reqId, ok ? "true" : "false"));
                    }
                    else if (cmd == "setMicMute")
                    {
                        bool muted = ExtractBool(line, "muted", false);
                        bool ok = AudioController.SetMute(1, muted);
                        Console.WriteLine(string.Format("{{\"id\":{0},\"ok\":{1}}}", reqId, ok ? "true" : "false"));
                    }
                    else if (cmd == "quit")
                    {
                        Console.WriteLine(string.Format("{{\"id\":{0},\"ok\":true}}", reqId));
                        break;
                    }
                    else
                    {
                        Console.WriteLine(string.Format("{{\"id\":{0},\"ok\":false,\"error\":\"unknown cmd\"}}", reqId));
                    }
                }
                catch (Exception ex)
                {
                    Console.WriteLine(string.Format("{{\"id\":{0},\"ok\":false,\"error\":\"{1}\"}}", reqId, Esc(ex.Message)));
                }
                Console.Out.Flush();
            }
        }
    }
}
