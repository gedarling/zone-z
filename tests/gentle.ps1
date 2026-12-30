# Keeps test browsers out of the way: together they get 35% of the processor at most, at low priority.
# Set ZONEZ_CPU to use another percentage.
#
# Chrome raises the priority of its drawing process whatever it was started with, so this uses a
# Windows job object, which holds a program and everything it starts to its limits. Every page joins
# the same one, and what is in it closes if the tests are stopped. Don't limit it to certain
# processor threads instead: Chrome freezes when it isn't allowed to choose them.
$TestShare = if ($env:ZONEZ_CPU) { [Math]::Max(5, [Math]::Min(100, [int]$env:ZONEZ_CPU)) } else { 35 }

# Takes a moment, so do it before starting the browser, which has to be caught before it starts others.
function Initialize-Limits {
  if ('ZoneZ.Job' -as [type]) { return }
  Add-Type -TypeDefinition @'
using System;
using System.Runtime.InteropServices;
namespace ZoneZ {
  public static class Job {
    [StructLayout(LayoutKind.Sequential)] struct Limits { // JOBOBJECT_EXTENDED_LIMIT_INFORMATION
      public long ProcessTime, JobTime; public uint Flags; public UIntPtr MinSet, MaxSet; public uint MostProcesses; public UIntPtr Affinity; public uint Priority, Scheduling;
      public ulong Reads, Writes, Others, ReadBytes, WriteBytes, OtherBytes; public UIntPtr ProcessMemory, JobMemory, PeakProcess, PeakJob;
    }
    [StructLayout(LayoutKind.Sequential)] struct Rate { public uint Flags, Share; } // JOBOBJECT_CPU_RATE_CONTROL_INFORMATION
    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)] static extern IntPtr CreateJobObject(IntPtr security, string name);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool SetInformationJobObject(IntPtr job, int kind, ref Limits limits, int size);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool SetInformationJobObject(IntPtr job, int kind, ref Rate rate, int size);
    [DllImport("kernel32.dll", SetLastError = true)] static extern bool AssignProcessToJobObject(IntPtr job, IntPtr process);
    static IntPtr job;
    public static bool Hold(IntPtr process, int percent) {
      if (job == IntPtr.Zero) job = CreateJobObject(IntPtr.Zero, "ZoneZTests"); // opens it if another page made it
      Limits l = new Limits();
      l.Flags = 0x20 | 0x2000; // priority, and close everything along with the job
      l.Priority = 0x4000; // below normal
      Rate r = new Rate();
      r.Flags = 0x1 | 0x4; // on, as a hard cap
      r.Share = (uint)percent * 100;
      return SetInformationJobObject(job, 9, ref l, Marshal.SizeOf(l)) && SetInformationJobObject(job, 15, ref r, Marshal.SizeOf(r)) && AssignProcessToJobObject(job, process);
    }
  }
}
'@
}
function Limit-Process($process) {
  if (-not [ZoneZ.Job]::Hold($process.Handle, $TestShare) -and -not $process.HasExited) { Write-Warning "Couldn't limit how much of the processor the tests use" }
}
