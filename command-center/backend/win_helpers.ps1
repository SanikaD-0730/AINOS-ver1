param(
    [Parameter(Mandatory = $true)]
    [ValidateSet("vol-get", "vol-set", "bt-status", "bt-toggle", "bt-scan", "bt-connect")]
    [string]$Action,
    [int]$Level = -1,
    [string]$Muted = "",
    [string]$Enabled = "",
    [string]$DeviceId = ""
)

$ErrorActionPreference = "Stop"

function Invoke-WinRtAwait {
    param($WinRtTask, [Type]$ResultType, [int]$TimeoutMs = -1)
    if (-not $script:AsTaskGeneric) {
        Add-Type -AssemblyName System.Runtime.WindowsRuntime
        $script:AsTaskGeneric = ([System.WindowsRuntimeSystemExtensions].GetMethods() | Where-Object {
            $_.Name -eq 'AsTask' -and $_.GetParameters().Count -eq 1 -and $_.GetParameters()[0].ParameterType.Name -eq 'IAsyncOperation`1'
        })[0]
    }
    $asTask = $script:AsTaskGeneric.MakeGenericMethod($ResultType)
    $netTask = $asTask.Invoke($null, @($WinRtTask))
    if ($TimeoutMs -gt 0) {
        if (-not $netTask.Wait($TimeoutMs)) { return $null }
    } else {
        $netTask.Wait(-1) | Out-Null
    }
    return $netTask.Result
}

function Ensure-CoreAudioType {
    if ("CoreAudioBridge" -as [type]) { return }
    $code = @'
using System;
using System.Runtime.InteropServices;

[Guid("5CDF2C82-841E-4546-9722-0CF74078229A"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IAudioEndpointVolume {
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

[Guid("D666063F-1587-4E43-81F1-B948E807363F"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDevice {
    int Activate(ref Guid iid, int dwClsCtx, IntPtr pActivationParams, [MarshalAs(UnmanagedType.IUnknown)] out object ppInterface);
}

[Guid("A95664D2-9614-4F35-A746-DE8DB63617E6"), InterfaceType(ComInterfaceType.InterfaceIsIUnknown)]
interface IMMDeviceEnumerator {
    int EnumAudioEndpoints(int dataFlow, int dwStateMask, out IntPtr ppDevices);
    int GetDefaultAudioEndpoint(int dataFlow, int role, out IMMDevice ppEndpoint);
}

[ComImport, Guid("BCDE0395-E52F-467C-8E3D-C4579291692E")]
class MMDeviceEnumeratorCom {}

public static class CoreAudioBridge {
    private static IAudioEndpointVolume GetEndpoint() {
        var enumerator = (IMMDeviceEnumerator)(new MMDeviceEnumeratorCom());
        IMMDevice device;
        int hr = enumerator.GetDefaultAudioEndpoint(0, 1, out device);
        Marshal.ThrowExceptionForHR(hr);
        Guid iid = typeof(IAudioEndpointVolume).GUID;
        object obj;
        hr = device.Activate(ref iid, 23, IntPtr.Zero, out obj);
        Marshal.ThrowExceptionForHR(hr);
        return (IAudioEndpointVolume)obj;
    }

    public static void GetState(out int percent, out bool muted) {
        var vol = GetEndpoint();
        float scalar;
        Marshal.ThrowExceptionForHR(vol.GetMasterVolumeLevelScalar(out scalar));
        Marshal.ThrowExceptionForHR(vol.GetMute(out muted));
        percent = (int)Math.Round(scalar * 100.0f);
    }

    public static void SetState(int levelPercent, int muteFlag) {
        var vol = GetEndpoint();
        Guid ctx = Guid.Empty;
        if (levelPercent >= 0) {
            float clamped = Math.Max(0.0f, Math.Min(1.0f, levelPercent / 100.0f));
            Marshal.ThrowExceptionForHR(vol.SetMasterVolumeLevelScalar(clamped, ref ctx));
        }
        if (muteFlag >= 0) {
            Marshal.ThrowExceptionForHR(vol.SetMute(muteFlag == 1, ref ctx));
        }
    }
}
'@
    Add-Type -TypeDefinition $code -ErrorAction Stop
}

function Load-BluetoothTypes {
    Add-Type -AssemblyName System.Runtime.WindowsRuntime
    [Windows.Devices.Radios.Radio, Windows.System.Devices, ContentType = WindowsRuntime] | Out-Null
    [Windows.Devices.Radios.RadioAccessStatus, Windows.System.Devices, ContentType = WindowsRuntime] | Out-Null
    [Windows.Devices.Radios.RadioState, Windows.System.Devices, ContentType = WindowsRuntime] | Out-Null
    [Windows.Devices.Radios.RadioKind, Windows.System.Devices, ContentType = WindowsRuntime] | Out-Null
    [Windows.Devices.Enumeration.DeviceInformation, Windows.Devices.Enumeration, ContentType = WindowsRuntime] | Out-Null
    [Windows.Devices.Enumeration.DeviceInformationKind, Windows.Devices.Enumeration, ContentType = WindowsRuntime] | Out-Null
    [Windows.Devices.Enumeration.DevicePairingResultStatus, Windows.Devices.Enumeration, ContentType = WindowsRuntime] | Out-Null
    [Windows.Devices.Bluetooth.BluetoothDevice, Windows.Devices.Bluetooth, ContentType = WindowsRuntime] | Out-Null
    [Windows.Devices.Bluetooth.BluetoothConnectionStatus, Windows.Devices.Bluetooth, ContentType = WindowsRuntime] | Out-Null
}

function Get-BluetoothRadio {
    Load-BluetoothTypes
    $radios = Invoke-WinRtAwait ([Windows.Devices.Radios.Radio]::GetRadiosAsync()) ([System.Collections.Generic.IReadOnlyList[Windows.Devices.Radios.Radio]])
    return ($radios | Where-Object { $_.Kind -eq [Windows.Devices.Radios.RadioKind]::Bluetooth } | Select-Object -First 1)
}

function Get-PairedBluetoothDevices {
    param([bool]$RadioOn)
    $list = @()
    $selector = [Windows.Devices.Bluetooth.BluetoothDevice]::GetDeviceSelectorFromPairingState($true)
    $devices = Invoke-WinRtAwait ([Windows.Devices.Enumeration.DeviceInformation]::FindAllAsync($selector)) ([Windows.Devices.Enumeration.DeviceInformationCollection])
    foreach ($d in $devices) {
        $connected = $false
        if ($RadioOn) {
            try {
                $btDev = Invoke-WinRtAwait ([Windows.Devices.Bluetooth.BluetoothDevice]::FromIdAsync($d.Id)) ([Windows.Devices.Bluetooth.BluetoothDevice])
                if ($btDev -and $btDev.ConnectionStatus -eq [Windows.Devices.Bluetooth.BluetoothConnectionStatus]::Connected) {
                    $connected = $true
                }
            } catch {}
        }
        $list += [PSCustomObject]@{
            id = $d.Id
            name = if ($d.Name) { $d.Name } else { "Unnamed Bluetooth device" }
            paired = $true
            connected = $connected
            can_pair = $false
            kind = "classic"
        }
    }
    return $list
}

switch ($Action) {
    "vol-get" {
        Ensure-CoreAudioType
        $pct = 0; $isMuted = $false
        [CoreAudioBridge]::GetState([ref]$pct, [ref]$isMuted)
        [PSCustomObject]@{ supported = $true; level = $pct; muted = $isMuted } | ConvertTo-Json -Compress
    }
    "vol-set" {
        Ensure-CoreAudioType
        $muteFlag = -1
        if ($Muted -eq "true") { $muteFlag = 1 }
        elseif ($Muted -eq "false") { $muteFlag = 0 }
        [CoreAudioBridge]::SetState($Level, $muteFlag)
        $pct = 0; $isMuted = $false
        [CoreAudioBridge]::GetState([ref]$pct, [ref]$isMuted)
        [PSCustomObject]@{ supported = $true; level = $pct; muted = $isMuted } | ConvertTo-Json -Compress
    }
    "bt-status" {
        $bt = Get-BluetoothRadio
        if (-not $bt) {
            [PSCustomObject]@{ supported = $false; enabled = $false; state = "Unavailable"; radio_name = $null; devices = @(); error = "No Bluetooth radio detected." } | ConvertTo-Json -Compress -Depth 4
            break
        }
        $isOn = ($bt.State -eq [Windows.Devices.Radios.RadioState]::On)
        $devices = @(Get-PairedBluetoothDevices -RadioOn $isOn)
        [PSCustomObject]@{
            supported = $true
            enabled = $isOn
            state = $bt.State.ToString()
            radio_name = $bt.Name
            devices = $devices
            error = $null
        } | ConvertTo-Json -Compress -Depth 4
    }
    "bt-toggle" {
        $bt = Get-BluetoothRadio
        if (-not $bt) {
            [PSCustomObject]@{ supported = $false; enabled = $false; state = "Unavailable"; error = "No Bluetooth radio detected." } | ConvertTo-Json -Compress
            break
        }
        $access = Invoke-WinRtAwait ([Windows.Devices.Radios.Radio]::RequestAccessAsync()) ([Windows.Devices.Radios.RadioAccessStatus])
        if ($access -ne [Windows.Devices.Radios.RadioAccessStatus]::Allowed) {
            [PSCustomObject]@{ supported = $true; enabled = ($bt.State -eq [Windows.Devices.Radios.RadioState]::On); state = $bt.State.ToString(); error = "OS denied Bluetooth radio access ($access)." } | ConvertTo-Json -Compress
            break
        }
        $target = if ($Enabled -eq "true") { [Windows.Devices.Radios.RadioState]::On } else { [Windows.Devices.Radios.RadioState]::Off }
        $res = Invoke-WinRtAwait ($bt.SetStateAsync($target)) ([Windows.Devices.Radios.RadioAccessStatus])
        Start-Sleep -Milliseconds 400
        $btAfter = Get-BluetoothRadio
        $isOn = ($btAfter.State -eq [Windows.Devices.Radios.RadioState]::On)
        $devices = @(Get-PairedBluetoothDevices -RadioOn $isOn)
        [PSCustomObject]@{
            supported = $true
            enabled = $isOn
            state = $btAfter.State.ToString()
            radio_name = $btAfter.Name
            devices = $devices
            error = if ($res -eq [Windows.Devices.Radios.RadioAccessStatus]::Allowed) { $null } else { "Failed to change Bluetooth state ($res)." }
        } | ConvertTo-Json -Compress -Depth 4
    }
    "bt-scan" {
        $bt = Get-BluetoothRadio
        if (-not $bt) {
            [PSCustomObject]@{ supported = $false; enabled = $false; status_type = "unsupported"; devices = @(); error = "No Bluetooth radio detected." } | ConvertTo-Json -Compress -Depth 4
            break
        }
        if ($bt.State -ne [Windows.Devices.Radios.RadioState]::On) {
            [PSCustomObject]@{ supported = $true; enabled = $false; status_type = "ok"; devices = @(); error = "Turn on Bluetooth before scanning for nearby devices." } | ConvertTo-Json -Compress -Depth 4
            break
        }
        $byId = @{}
        foreach ($d in (Get-PairedBluetoothDevices -RadioOn $true)) {
            $byId[$d.id] = $d
        }
        $scanNote = $null
        try {
            $unpairedSelector = [Windows.Devices.Bluetooth.BluetoothDevice]::GetDeviceSelectorFromPairingState($false)
            $discovered = Invoke-WinRtAwait ([Windows.Devices.Enumeration.DeviceInformation]::FindAllAsync($unpairedSelector)) ([Windows.Devices.Enumeration.DeviceInformationCollection]) -TimeoutMs 10000
            if ($null -eq $discovered) {
                $scanNote = "Nearby inquiry timed out; showing paired devices."
            } else {
                foreach ($info in $discovered) {
                    if (-not $info.Name -or $byId.ContainsKey($info.Id)) { continue }
                    $byId[$info.Id] = [PSCustomObject]@{
                        id = $info.Id
                        name = $info.Name
                        paired = [bool]$info.Pairing.IsPaired
                        connected = $false
                        can_pair = [bool]$info.Pairing.CanPair
                        kind = "classic"
                    }
                }
            }
        } catch {
            $scanNote = "Nearby scan failed ($($_.Exception.Message)); showing paired devices."
        }
        $ordered = @($byId.Values | Sort-Object -Property @{Expression = "connected"; Descending = $true}, @{Expression = "paired"; Descending = $true}, @{Expression = "name"; Descending = $false})
        [PSCustomObject]@{
            supported = $true
            enabled = $true
            state = $bt.State.ToString()
            radio_name = $bt.Name
            devices = $ordered
            error = $scanNote
        } | ConvertTo-Json -Compress -Depth 4
    }
    "bt-connect" {
        $bt = Get-BluetoothRadio
        if (-not $bt -or $bt.State -ne [Windows.Devices.Radios.RadioState]::On) {
            [PSCustomObject]@{ success = $false; connected = $false; paired = $false; message = "Bluetooth radio is turned off." } | ConvertTo-Json -Compress
            break
        }
        $devInfo = Invoke-WinRtAwait ([Windows.Devices.Enumeration.DeviceInformation]::CreateFromIdAsync($DeviceId)) ([Windows.Devices.Enumeration.DeviceInformation])
        if (-not $devInfo) {
            [PSCustomObject]@{ success = $false; connected = $false; paired = $false; message = "Selected Bluetooth device was not found." } | ConvertTo-Json -Compress
            break
        }
        if (-not $devInfo.Pairing.IsPaired) {
            if (-not $devInfo.Pairing.CanPair) {
                [PSCustomObject]@{ success = $false; connected = $false; paired = $false; message = "$($devInfo.Name) cannot be paired directly." } | ConvertTo-Json -Compress
                break
            }
            $pairResult = Invoke-WinRtAwait ($devInfo.Pairing.PairAsync()) ([Windows.Devices.Enumeration.DevicePairingResult])
            $statusName = $pairResult.Status.ToString()
            if ($pairResult.Status -ne [Windows.Devices.Enumeration.DevicePairingResultStatus]::Paired -and $pairResult.Status -ne [Windows.Devices.Enumeration.DevicePairingResultStatus]::AlreadyPaired) {
                [PSCustomObject]@{
                    success = $false
                    connected = $false
                    paired = $false
                    message = "Pairing failed ($statusName). Some devices require PIN confirmation in Windows Settings."
                } | ConvertTo-Json -Compress
                break
            }
        }
        $isConnected = $false
        if ($DeviceId -match "^Bluetooth#") {
            try {
                $btDev = Invoke-WinRtAwait ([Windows.Devices.Bluetooth.BluetoothDevice]::FromIdAsync($DeviceId)) ([Windows.Devices.Bluetooth.BluetoothDevice])
                if ($btDev) {
                    $null = Invoke-WinRtAwait ($btDev.GetRfcommServicesAsync([Windows.Devices.Bluetooth.BluetoothCacheMode]::Uncached)) ([Windows.Devices.Bluetooth.Rfcomm.RfcommDeviceServicesResult])
                    $btDevAfter = Invoke-WinRtAwait ([Windows.Devices.Bluetooth.BluetoothDevice]::FromIdAsync($DeviceId)) ([Windows.Devices.Bluetooth.BluetoothDevice])
                    $isConnected = ($btDevAfter -and $btDevAfter.ConnectionStatus -eq [Windows.Devices.Bluetooth.BluetoothConnectionStatus]::Connected)
                }
            } catch {}
        }
        $devAfter = Invoke-WinRtAwait ([Windows.Devices.Enumeration.DeviceInformation]::CreateFromIdAsync($DeviceId)) ([Windows.Devices.Enumeration.DeviceInformation])
        $pairedAfter = if ($devAfter) { [bool]$devAfter.Pairing.IsPaired } else { $true }
        $msg = if ($isConnected) {
            "Connected to $($devInfo.Name)."
        } elseif ($pairedAfter) {
            "$($devInfo.Name) is paired, but Windows did not establish an active profile connection (turn on the device or finish audio handoff in Windows Bluetooth settings)."
        } else {
            "Unable to verify connection to $($devInfo.Name)."
        }
        [PSCustomObject]@{
            success = $isConnected
            connected = $isConnected
            paired = $pairedAfter
            message = $msg
        } | ConvertTo-Json -Compress
    }
}
