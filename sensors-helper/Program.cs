// The Windows Book — sensor reader.
// Started by the book (through its own scheduled task, so there is no admin prompt each time).
// Connects to the pipe the book has opened, then every 2 seconds writes one line of JSON:
// every hardware part LibreHardwareMonitor finds, with all its sensors.
// Stops as soon as the book closes the pipe, or after 20 s without a reader.
using System;
using System.Globalization;
using System.IO;
using System.IO.Pipes;
using System.Text;
using System.Threading;
using LibreHardwareMonitor.Hardware;

namespace TwbSensors
{
    static class Program
    {
        static readonly CultureInfo Inv = CultureInfo.InvariantCulture;

        static int Main(string[] args)
        {
            // the pipe is named after this Windows session, so two people signed in at once never mix up
            string pipe = "TheWindowsBook.Sensors." + System.Diagnostics.Process.GetCurrentProcess().SessionId;
            bool once = args.Length > 0 && args[0] == "--once";   // for testing: print one reading and stop
            var pc = new Computer
            {
                IsCpuEnabled = true, IsGpuEnabled = true, IsMemoryEnabled = true, IsMotherboardEnabled = true,
                IsControllerEnabled = true, IsStorageEnabled = true, IsPsuEnabled = true, IsBatteryEnabled = true,
                IsNetworkEnabled = false
            };
            try { pc.Open(); } catch (Exception e) { if (once) Console.Error.WriteLine(e); }
            try
            {
                if (once) { Update(pc); Thread.Sleep(1000); Update(pc); Console.Out.Write(Json(pc)); return 0; }
                using (var c = new NamedPipeClientStream(".", pipe, PipeDirection.Out))
                {
                    c.Connect(20000);
                    var w = new StreamWriter(c, new UTF8Encoding(false)) { AutoFlush = true, NewLine = "\n" };
                    while (true)
                    {
                        Update(pc);
                        w.WriteLine(Json(pc));   // throws when the book has gone: we stop
                        Thread.Sleep(2000);
                    }
                }
            }
            catch (Exception) { return 1; }
            finally { try { pc.Close(); } catch { } }
        }

        static void Update(Computer pc)
        {
            foreach (var h in pc.Hardware) { Upd(h); }
        }
        static void Upd(IHardware h)
        {
            try { h.Update(); } catch { }
            foreach (var s in h.SubHardware) Upd(s);
        }

        // the same shape as LibreHardwareMonitor's own web server (data.json), so the book reads both the same way
        static int id;
        static string Json(Computer pc)
        {
            id = 0;
            var sb = new StringBuilder(64 * 1024);
            sb.Append("{\"id\":0,\"Text\":\"Sensor\",\"Children\":[");
            bool first = true;
            foreach (var h in pc.Hardware) { if (!first) sb.Append(','); first = false; Hw(sb, h); }
            sb.Append("]}");
            return sb.ToString();
        }
        static void Hw(StringBuilder sb, IHardware h)
        {
            sb.Append("{\"id\":").Append(++id).Append(",\"Text\":").Append(Str(h.Name))
              .Append(",\"HardwareId\":").Append(Str(h.Identifier.ToString()))
              .Append(",\"ImageURL\":").Append(Str("images_icon/" + Icon(h.HardwareType)))
              .Append(",\"Children\":[");
            bool first = true;
            foreach (var s in h.SubHardware) { if (!first) sb.Append(','); first = false; Hw(sb, s); }
            foreach (SensorType t in Enum.GetValues(typeof(SensorType)))
            {
                bool any = false;
                foreach (var s in h.Sensors)
                {
                    if (s.SensorType != t) continue;
                    if (!any) { if (!first) sb.Append(','); first = false; sb.Append("{\"id\":").Append(++id).Append(",\"Text\":").Append(Str(Group(t))).Append(",\"Children\":["); any = true; }
                    else sb.Append(',');
                    sb.Append("{\"id\":").Append(++id).Append(",\"Text\":").Append(Str(s.Name))
                      .Append(",\"SensorId\":").Append(Str(s.Identifier.ToString()))
                      .Append(",\"Type\":").Append(Str(t.ToString()))
                      .Append(",\"Value\":").Append(Num(s.Value))
                      .Append(",\"Min\":").Append(Num(s.Min))
                      .Append(",\"Max\":").Append(Num(s.Max))
                      .Append(",\"Children\":[]}");
                }
                if (any) sb.Append("]}");
            }
            sb.Append("]}");
        }
        static string Num(float? v) => v.HasValue && !float.IsNaN(v.Value) && !float.IsInfinity(v.Value) ? v.Value.ToString("0.###", Inv) : "null";
        static string Group(SensorType t)
        {
            switch (t)
            {
                case SensorType.Temperature: return "Temperatures";
                case SensorType.Fan: return "Fans";
                case SensorType.Clock: return "Clocks";
                case SensorType.Power: return "Powers";
                case SensorType.Voltage: return "Voltages";
                case SensorType.Control: return "Controls";
                case SensorType.SmallData: return "Small Data";
                case SensorType.Current: return "Currents";
                case SensorType.Level: return "Levels";
                case SensorType.Factor: return "Factors";
                case SensorType.Throughput: return "Throughput";
                default: return t.ToString();
            }
        }
        static string Icon(HardwareType t)
        {
            switch (t)
            {
                case HardwareType.Cpu: return "cpu.png";
                case HardwareType.GpuNvidia: return "nvidia.png";
                case HardwareType.GpuAmd: return "ati.png";
                case HardwareType.GpuIntel: return "intel.png";
                case HardwareType.Memory: return "ram.png";
                case HardwareType.Motherboard: return "mainboard.png";
                case HardwareType.SuperIO: return "chip.png";
                case HardwareType.EmbeddedController: return "chip.png";
                case HardwareType.Storage: return "hdd.png";
                case HardwareType.Psu: return "power.png";
                case HardwareType.Battery: return "battery.png";
                case HardwareType.Cooler: return "fan.png";
                default: return t.ToString().ToLowerInvariant() + ".png";
            }
        }
        static string Str(string s)
        {
            if (s == null) return "\"\"";
            var b = new StringBuilder(s.Length + 2).Append('"');
            foreach (char c in s)
            {
                if (c == '"' || c == '\\') b.Append('\\').Append(c);
                else if (c < 0x20) b.Append("\\u").Append(((int)c).ToString("x4"));
                else b.Append(c);
            }
            return b.Append('"').ToString();
        }
    }
}
