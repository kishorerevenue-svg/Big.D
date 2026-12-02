// 🖥 Habit Desk for Windows: lets the Habit AI app (on a phone) see and use this PC, through the Habit server.
//
//  • Link to my Habit: type the 6-digit code from Habit (Work › ⋮ › Habit Desk › Add a PC). Your own PCs then open from
//    your phone; the red bar always shows while you are viewing.
//  • Get help: tap "Get a help code" and read the 9 digits to the person helping you. They type it in Habit, and you
//    must tap Accept (they only SEE your screen until you tick "Allow control").
//  • While anyone is viewing: a red bar at the top of the screen, with Stop. Nothing is recorded.
using System;
using System.Collections.Generic;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.IO;
using System.Linq;
using System.Net;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Forms;
using Microsoft.Win32;

namespace HabitDesk
{
    static class Program
    {
        [STAThread]
        static void Main()
        {
            bool first;
            using (var one = new Mutex(true, "HabitDesk-one-copy", out first))
            {
                if (!first) { MessageBox.Show("Habit Desk is already running (look near the clock).", "Habit Desk"); return; }
                ServicePointManager.SecurityProtocol = SecurityProtocolType.Tls12;
                ServicePointManager.DefaultConnectionLimit = 8;
                Application.EnableVisualStyles();
                Application.SetCompatibleTextRenderingDefault(false);
                Application.Run(new MainForm());
            }
        }
    }

    // ---------------- settings (this PC's id and key; kept in %APPDATA%\HabitDesk) ----------------
    static class Settings
    {
        static readonly string Dir = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.ApplicationData), "HabitDesk");
        static readonly string FileName = Path.Combine(Dir, "settings.txt");
        static Dictionary<string, string> v = Load();
        static Dictionary<string, string> Load()
        {
            var d = new Dictionary<string, string>();
            try { foreach (var l in File.ReadAllLines(FileName)) { var i = l.IndexOf('='); if (i > 0) d[l.Substring(0, i)] = l.Substring(i + 1); } } catch { }
            return d;
        }
        public static string Get(string k) { string s; return v.TryGetValue(k, out s) ? s : ""; }
        public static void Set(string k, string s)
        {
            v[k] = s ?? "";
            try { Directory.CreateDirectory(Dir); File.WriteAllLines(FileName, v.Select(p => p.Key + "=" + p.Value)); } catch { }
        }
    }

    // ---------------- talking to the Habit server ----------------
    static class Server
    {
        public const string Base = "https://bigdai.tech";
        static readonly JavaScriptSerializer Json = new JavaScriptSerializer { MaxJsonLength = 8 * 1024 * 1024 };
        public static string Key => Settings.Get("pc") + "." + Settings.Get("key");

        public static Dictionary<string, object> Call(string method, string path, object body = null, int timeoutMs = 20000, bool auth = true)
        {
            var req = (HttpWebRequest)WebRequest.Create(Base + path);
            req.Method = method; req.Timeout = timeoutMs; req.ReadWriteTimeout = timeoutMs;
            req.UserAgent = "HabitDesk/1.0";
            if (auth) req.Headers["X-Desk-Key"] = Key;
            if (body != null)
            {
                var b = Encoding.UTF8.GetBytes(Json.Serialize(body));
                req.ContentType = "application/json"; req.ContentLength = b.Length;
                using (var s = req.GetRequestStream()) s.Write(b, 0, b.Length);
            }
            else if (method == "POST") req.ContentLength = 0;
            try
            {
                using (var r = (HttpWebResponse)req.GetResponse()) return Read(r);
            }
            catch (WebException e) when (e.Response is HttpWebResponse)
            {
                using (var r = (HttpWebResponse)e.Response) { var d = Read(r); d["_status"] = (int)r.StatusCode; return d; }
            }
        }
        static Dictionary<string, object> Read(HttpWebResponse r)
        {
            using (var sr = new StreamReader(r.GetResponseStream(), Encoding.UTF8))
            {
                var t = sr.ReadToEnd();
                try { return Json.Deserialize<Dictionary<string, object>>(t) ?? new Dictionary<string, object>(); }
                catch { return new Dictionary<string, object>(); }
            }
        }
        public static Dictionary<string, object> Frame(string sid, byte[] jpeg, int w, int h)
        {
            var req = (HttpWebRequest)WebRequest.Create(Base + "/api/desk/pc/frame?sid=" + Uri.EscapeDataString(sid));
            req.Method = "POST"; req.Timeout = 15000; req.UserAgent = "HabitDesk/1.0";
            req.Headers["X-Desk-Key"] = Key; req.Headers["X-W"] = w.ToString(); req.Headers["X-H"] = h.ToString();
            req.ContentType = "image/jpeg"; req.ContentLength = jpeg.Length;
            using (var s = req.GetRequestStream()) s.Write(jpeg, 0, jpeg.Length);
            using (var r = (HttpWebResponse)req.GetResponse()) return Read(r);
        }
        public static string S(Dictionary<string, object> d, string k) { object o; return d != null && d.TryGetValue(k, out o) && o != null ? o.ToString() : ""; }
        public static bool B(Dictionary<string, object> d, string k) { object o; return d != null && d.TryGetValue(k, out o) && o is bool && (bool)o; }
        public static Dictionary<string, object> O(Dictionary<string, object> d, string k) { object o; return d != null && d.TryGetValue(k, out o) ? o as Dictionary<string, object> : null; }
    }

    // ---------------- the screen and the phone's taps ----------------
    static class Win
    {
        [DllImport("user32.dll")] static extern bool SetCursorPos(int x, int y);
        [DllImport("user32.dll")] static extern void mouse_event(uint f, uint dx, uint dy, int data, UIntPtr extra);
        [DllImport("user32.dll")] static extern void keybd_event(byte vk, byte scan, uint flags, UIntPtr extra);
        const uint LDOWN = 0x02, LUP = 0x04, RDOWN = 0x08, RUP = 0x10, WHEEL = 0x0800, KEYUP = 0x2;

        public static Rectangle Area => Screen.PrimaryScreen.Bounds;

        /** The screen as a JPEG, at most [maxW] wide. */
        public static byte[] Shot(int maxW, long quality, out int w, out int h)
        {
            var a = Area; w = a.Width; h = a.Height;
            using (var full = new Bitmap(a.Width, a.Height, PixelFormat.Format24bppRgb))
            {
                using (var g = Graphics.FromImage(full)) g.CopyFromScreen(a.Left, a.Top, 0, 0, a.Size, CopyPixelOperation.SourceCopy);
                DrawCursor(full, a);
                var scale = Math.Min(1.0, maxW / (double)a.Width);
                int tw = (int)(a.Width * scale), th = (int)(a.Height * scale);
                using (var small = new Bitmap(tw, th, PixelFormat.Format24bppRgb))
                {
                    using (var g = Graphics.FromImage(small)) { g.InterpolationMode = InterpolationMode.HighQualityBilinear; g.DrawImage(full, 0, 0, tw, th); }
                    var enc = ImageCodecInfo.GetImageEncoders().First(c => c.MimeType == "image/jpeg");
                    var ps = new EncoderParameters(1); ps.Param[0] = new EncoderParameter(System.Drawing.Imaging.Encoder.Quality, quality);
                    using (var ms = new MemoryStream()) { small.Save(ms, enc, ps); return ms.ToArray(); }
                }
            }
        }
        static void DrawCursor(Bitmap b, Rectangle a)
        {
            try
            {
                var p = Cursor.Position;
                using (var g = Graphics.FromImage(b))
                {
                    int x = p.X - a.Left, y = p.Y - a.Top;
                    var arrow = new[] { new Point(x, y), new Point(x, y + 22), new Point(x + 6, y + 16), new Point(x + 11, y + 26), new Point(x + 15, y + 24), new Point(x + 10, y + 15), new Point(x + 17, y + 15) };
                    g.FillPolygon(Brushes.White, arrow); g.DrawPolygon(new Pen(Color.Black, 1.5f), arrow);
                }
            }
            catch { }
        }

        static Point At(double fx, double fy) { var a = Area; return new Point(a.Left + (int)Math.Round(fx * (a.Width - 1)), a.Top + (int)Math.Round(fy * (a.Height - 1))); }

        public static void Apply(Dictionary<string, object> e)
        {
            var t = Server.S(e, "t");
            double x = D(e, "x"), y = D(e, "y");
            switch (t)
            {
                case "move": { var p = At(x, y); SetCursorPos(p.X, p.Y); break; }
                case "click":
                    {
                        var p = At(x, y); SetCursorPos(p.X, p.Y); Thread.Sleep(30);
                        bool right = Server.S(e, "b") == "r";
                        int times = Server.B(e, "dbl") ? 2 : 1;
                        for (int i = 0; i < times; i++) { mouse_event(right ? RDOWN : LDOWN, 0, 0, 0, UIntPtr.Zero); Thread.Sleep(30); mouse_event(right ? RUP : LUP, 0, 0, 0, UIntPtr.Zero); Thread.Sleep(60); }
                        break;
                    }
                case "drag":
                    {
                        var p = At(x, y); var q = At(D(e, "x2"), D(e, "y2"));
                        SetCursorPos(p.X, p.Y); Thread.Sleep(30); mouse_event(LDOWN, 0, 0, 0, UIntPtr.Zero);
                        for (int i = 1; i <= 10; i++) { SetCursorPos(p.X + (q.X - p.X) * i / 10, p.Y + (q.Y - p.Y) * i / 10); Thread.Sleep(15); }
                        mouse_event(LUP, 0, 0, 0, UIntPtr.Zero); break;
                    }
                case "scroll": mouse_event(WHEEL, 0, 0, -120 * (int)D(e, "dy"), UIntPtr.Zero); break;
                case "text": SendKeys.SendWait(Escape(Server.S(e, "s"))); break;
                case "key": Key(Server.S(e, "k").ToLowerInvariant()); break;
            }
        }
        static double D(Dictionary<string, object> e, string k) { double d; return double.TryParse(Server.S(e, k), System.Globalization.NumberStyles.Float, System.Globalization.CultureInfo.InvariantCulture, out d) ? d : 0; }
        static string Escape(string s)
        {
            var sb = new StringBuilder();
            foreach (var c in s) { if ("+^%~(){}[]".IndexOf(c) >= 0) sb.Append('{').Append(c).Append('}'); else if (c == '\n') sb.Append("{ENTER}"); else sb.Append(c); }
            return sb.ToString();
        }
        static void Key(string k)
        {
            if (k == "win") { keybd_event(0x5B, 0, 0, UIntPtr.Zero); keybd_event(0x5B, 0, KEYUP, UIntPtr.Zero); return; }
            var map = new Dictionary<string, string> {
                { "enter", "{ENTER}" }, { "backspace", "{BACKSPACE}" }, { "tab", "{TAB}" }, { "esc", "{ESC}" }, { "del", "{DEL}" },
                { "up", "{UP}" }, { "down", "{DOWN}" }, { "left", "{LEFT}" }, { "right", "{RIGHT}" }, { "home", "{HOME}" }, { "end", "{END}" },
                { "pgup", "{PGUP}" }, { "pgdn", "{PGDN}" }, { "f5", "{F5}" },
                { "ctrl+c", "^c" }, { "ctrl+v", "^v" }, { "ctrl+x", "^x" }, { "ctrl+z", "^z" }, { "ctrl+a", "^a" }, { "ctrl+s", "^s" }, { "ctrl+p", "^p" }, { "alt+tab", "%{TAB}" }, { "alt+f4", "%{F4}" } };
            string s; if (map.TryGetValue(k, out s)) SendKeys.SendWait(s);
        }
    }

    // ---------------- the red bar: always on top while anyone is viewing ----------------
    class RedBar : Form
    {
        readonly Label text = new Label();
        readonly CheckBox control = new CheckBox();
        public event Action StopClicked;
        public event Action<bool> ControlChanged;
        bool quiet;
        public RedBar()
        {
            FormBorderStyle = FormBorderStyle.None; TopMost = true; ShowInTaskbar = false; BackColor = Color.FromArgb(200, 30, 30);
            StartPosition = FormStartPosition.Manual; var a = Screen.PrimaryScreen.WorkingArea;
            Bounds = new Rectangle(a.Left + a.Width / 2 - 330, a.Top, 660, 34);
            text.ForeColor = Color.White; text.Font = new Font("Nirmala UI", 10f, FontStyle.Bold); text.AutoSize = false; text.TextAlign = ContentAlignment.MiddleLeft;
            text.Bounds = new Rectangle(10, 0, 420, 34);
            control.Text = "Allow control"; control.ForeColor = Color.White; control.Font = new Font("Segoe UI", 9f); control.Bounds = new Rectangle(432, 6, 120, 22);
            control.CheckedChanged += (s, e) => { if (!quiet) ControlChanged?.Invoke(control.Checked); };
            var stop = new Button { Text = "Stop", Bounds = new Rectangle(570, 4, 80, 26), BackColor = Color.White, ForeColor = Color.FromArgb(180, 20, 20), FlatStyle = FlatStyle.Flat, Font = new Font("Segoe UI", 9f, FontStyle.Bold) };
            stop.Click += (s, e) => StopClicked?.Invoke();
            Controls.Add(text); Controls.Add(control); Controls.Add(stop);
        }
        protected override bool ShowWithoutActivation => true;
        public void Show(string who, bool help, bool ctl)
        {
            text.Text = "📱 Habit Desk: " + who + " is viewing your screen" + (ctl ? " and can use it" : "");
            control.Visible = help; quiet = true; control.Checked = ctl; quiet = false;
            if (!Visible) Show(); TopMost = true;
        }
    }

    // ---------------- the window ----------------
    class MainForm : Form
    {
        readonly Label status = new Label(), helpCode = new Label(), note = new Label();
        readonly TextBox code = new TextBox();
        readonly CheckBox startup = new CheckBox();
        readonly NotifyIcon tray = new NotifyIcon();
        readonly RedBar bar = new RedBar();
        volatile string liveSid = "", liveWho = "";
        volatile bool liveControl, liveHelp, running = true;
        Thread captureThread;
        readonly HashSet<string> asked = new HashSet<string>();

        public MainForm()
        {
            Text = "Habit Desk"; Font = new Font("Nirmala UI", 10f); ClientSize = new Size(460, 470); FormBorderStyle = FormBorderStyle.FixedSingle; MaximizeBox = false;
            BackColor = Color.White; StartPosition = FormStartPosition.CenterScreen;
            Icon = MakeIcon();
            var title = new Label { Text = "🖥 Habit Desk", Font = new Font("Segoe UI", 16f, FontStyle.Bold), Bounds = new Rectangle(20, 14, 420, 34) };
            status.Bounds = new Rectangle(20, 50, 420, 24); status.ForeColor = Color.FromArgb(30, 110, 60);

            var l1 = new Label { Text = "1. Link to your Habit (your own PC)", Font = new Font("Segoe UI", 11f, FontStyle.Bold), Bounds = new Rectangle(20, 86, 420, 24) };
            var l1b = new Label { Text = "Habit › Work › ⋮ › Habit Desk › Add a PC: type its 6-digit code here.", Bounds = new Rectangle(20, 110, 420, 22), ForeColor = Color.DimGray, Font = new Font("Segoe UI", 9f) };
            code.Bounds = new Rectangle(20, 136, 200, 30); code.Font = new Font("Segoe UI", 14f); code.MaxLength = 6;
            var link = new Button { Text = "Link", Bounds = new Rectangle(230, 135, 90, 32) };
            link.Click += (s, e) => Link();

            var l2 = new Label { Text = "2. Get help from someone (like AnyDesk)", Font = new Font("Segoe UI", 11f, FontStyle.Bold), Bounds = new Rectangle(20, 184, 420, 24) };
            var get = new Button { Text = "Get a help code", Bounds = new Rectangle(20, 212, 160, 32) };
            get.Click += (s, e) => HelpCode();
            helpCode.Bounds = new Rectangle(190, 210, 250, 36); helpCode.Font = new Font("Consolas", 18f, FontStyle.Bold); helpCode.ForeColor = Color.FromArgb(30, 60, 150);

            note.Bounds = new Rectangle(20, 256, 420, 140); note.ForeColor = Color.FromArgb(150, 40, 20); note.Font = new Font("Nirmala UI", 9f);
            note.Text = "⚠ Give a help code ONLY to someone you asked for help. Banks, police, courts and the government never ask to see your screen. Never type an OTP or password while your screen is shared.\n" +
                        "⚠ మీరు సహాయం అడిగిన వారికి మాత్రమే హెల్ప్ కోడ్ ఇవ్వండి. బ్యాంకులు, పోలీసులు, ప్రభుత్వం ఎప్పుడూ మీ స్క్రీన్ చూడమని అడగరు. స్క్రీన్ షేర్ అయి ఉన్నప్పుడు OTP / పాస్‌వర్డ్ టైప్ చేయవద్దు.";

            startup.Text = "Start Habit Desk with Windows"; startup.Bounds = new Rectangle(20, 404, 300, 24);
            startup.Checked = Registry.GetValue(@"HKEY_CURRENT_USER\Software\Microsoft\Windows\CurrentVersion\Run", "HabitDesk", null) != null;
            startup.CheckedChanged += (s, e) => SetStartup(startup.Checked);
            var hide = new Button { Text = "Hide (keeps running)", Bounds = new Rectangle(290, 432, 150, 28) };
            hide.Click += (s, e) => Hide();

            Controls.AddRange(new Control[] { title, status, l1, l1b, code, link, l2, get, helpCode, note, startup, hide });

            tray.Icon = Icon; tray.Text = "Habit Desk"; tray.Visible = true;
            tray.ContextMenu = new ContextMenu(new[] { new MenuItem("Open Habit Desk", (s, e) => { Show(); Activate(); }), new MenuItem("Stop sharing", (s, e) => StopNow()), new MenuItem("Exit", (s, e) => { running = false; StopNow(); tray.Visible = false; Application.Exit(); }) });
            tray.DoubleClick += (s, e) => { Show(); Activate(); };
            bar.StopClicked += StopNow;
            bar.ControlChanged += on => { liveControl = on; var sid = liveSid; Async(() => Server.Call("POST", "/api/desk/pc/control", new Dictionary<string, object> { { "sid", sid }, { "control", on } })); };

            FormClosing += (s, e) => { if (e.CloseReason == CloseReason.UserClosing && running) { e.Cancel = true; Hide(); tray.ShowBalloonTip(3000, "Habit Desk", "Still running here, so your phone can reach this PC. Right-click › Exit to close it.", ToolTipIcon.Info); } };
            Shown += (s, e) => new Thread(Loop) { IsBackground = true }.Start();
        }

        static Icon MakeIcon()
        {
            var b = new Bitmap(32, 32);
            using (var g = Graphics.FromImage(b)) { g.SmoothingMode = SmoothingMode.AntiAlias; g.FillEllipse(new SolidBrush(Color.FromArgb(37, 99, 235)), 1, 1, 30, 30); g.DrawString("H", new Font("Segoe UI", 14f, FontStyle.Bold), Brushes.White, 6, 3); }
            return Icon.FromHandle(b.GetHicon());
        }
        void Ui(Action a) { try { if (IsHandleCreated) BeginInvoke(a); } catch { } }
        static void Async(Action a) => new Thread(() => { try { a(); } catch { } }) { IsBackground = true }.Start();
        void Status(string s) => Ui(() => status.Text = s);

        static void SetStartup(bool on)
        {
            using (var k = Registry.CurrentUser.OpenSubKey(@"Software\Microsoft\Windows\CurrentVersion\Run", true))
            { if (on) k.SetValue("HabitDesk", "\"" + Application.ExecutablePath + "\""); else k.DeleteValue("HabitDesk", false); }
        }

        bool Ready()
        {
            if (Settings.Get("pc") != "" && Settings.Get("key") != "") return true;
            var r = Server.Call("POST", "/api/desk/hello", new Dictionary<string, object> { { "name", Environment.MachineName }, { "ver", "1.0" } }, 20000, false);
            if (Server.S(r, "pc") == "") return false;
            Settings.Set("pc", Server.S(r, "pc")); Settings.Set("key", Server.S(r, "key"));
            return true;
        }

        void Link()
        {
            var c = new string(code.Text.Where(char.IsDigit).ToArray());
            if (c.Length != 6) { MessageBox.Show("Type the 6-digit code from Habit.", "Habit Desk"); return; }
            Async(() =>
            {
                if (!Ready()) { Status("Can't reach the Habit server. Check the internet."); return; }
                var r = Server.Call("POST", "/api/desk/pc/pair", new Dictionary<string, object> { { "code", c }, { "name", Environment.MachineName } });
                if (Server.B(r, "ok")) { Settings.Set("owner", Server.S(r, "owner")); Status("✔ Linked to " + (Server.S(r, "owner") == "" ? "your Habit" : Server.S(r, "owner")) + ". Open it from your phone."); Ui(() => code.Text = ""); }
                else Ui(() => MessageBox.Show(Server.S(r, "error") == "" ? "Couldn't link. Try a new code." : Server.S(r, "error"), "Habit Desk"));
            });
        }

        void HelpCode()
        {
            Async(() =>
            {
                if (!Ready()) { Status("Can't reach the Habit server. Check the internet."); return; }
                var r = Server.Call("POST", "/api/desk/pc/help-code");
                var c = Server.S(r, "code");
                Ui(() => helpCode.Text = c.Length == 9 ? c.Substring(0, 3) + " " + c.Substring(3, 3) + " " + c.Substring(6) : "—");
                if (c != "") Status("Read this code to the person helping you (15 minutes, one use).");
            });
        }

        // the server tells this PC when someone asks, and passes on the phone's taps
        void Loop()
        {
            int fails = 0;
            while (running)
            {
                try
                {
                    if (!Ready()) { Status("Can't reach the Habit server. Trying again…"); Thread.Sleep(10000); continue; }
                    var r = Server.Call("GET", "/api/desk/pc/poll", null, 35000);
                    if (r.ContainsKey("_status") && (int)r["_status"] == 401) { Settings.Set("pc", ""); Settings.Set("key", ""); continue; }
                    fails = 0;
                    if (liveSid == "") Status(Server.B(r, "linked") ? "✔ Ready: linked to " + (Settings.Get("owner") == "" ? "your Habit" : Settings.Get("owner")) + "." : "Ready. Link it to your Habit, or get a help code.");
                    var ask = Server.O(r, "ask");
                    if (ask != null && !asked.Contains(Server.S(ask, "sid"))) { asked.Add(Server.S(ask, "sid")); var a = ask; Ui(() => Ask(a)); }
                    var s = Server.O(r, "session");
                    if (s != null)
                    {
                        var sid = Server.S(s, "sid");
                        liveControl = Server.B(s, "control"); liveHelp = Server.S(s, "kind") == "help"; liveWho = Server.S(s, "who");
                        if (liveSid != sid) { liveSid = sid; StartCapture(); }
                        Ui(() => bar.Show(liveWho, liveHelp, liveControl));
                    }
                    else if (liveSid != "") EndLocal();
                    var inputs = r.ContainsKey("inputs") ? r["inputs"] as System.Collections.IEnumerable : null;
                    // (on the window's thread: typing with SendKeys needs it)
                    if (inputs != null && liveControl) foreach (var o in inputs) { var e = o as Dictionary<string, object>; if (e != null) try { Invoke((Action)(() => { try { Win.Apply(e); } catch { } })); } catch { } }
                }
                catch { if (++fails > 2) Status("No internet? Trying again…"); Thread.Sleep(Math.Min(15000, 2000 * fails)); }
            }
        }

        void Ask(Dictionary<string, object> a)
        {
            Show(); Activate(); TopMost = true;
            var f = new Form { Text = "Habit Desk: someone wants to see your screen", ClientSize = new Size(470, 300), FormBorderStyle = FormBorderStyle.FixedDialog, StartPosition = FormStartPosition.CenterScreen, TopMost = true, Font = new Font("Nirmala UI", 10f), MaximizeBox = false, MinimizeBox = false };
            var who = new Label { Text = "\"" + Server.S(a, "who") + "\" (a Habit user) wants to see your screen.", Font = new Font("Segoe UI", 11f, FontStyle.Bold), Bounds = new Rectangle(16, 14, 440, 44) };
            var warn = new Label { Bounds = new Rectangle(16, 60, 440, 140), ForeColor = Color.FromArgb(160, 30, 20),
                Text = "Accept ONLY if YOU asked this person for help, just now. Banks, police, courts and the government NEVER ask to see your screen. Never type an OTP or password while it is shared.\n\nమీరే ఇప్పుడు సహాయం అడిగితేనే ఒప్పుకోండి. బ్యాంకులు, పోలీసులు, ప్రభుత్వం ఎప్పుడూ మీ స్క్రీన్ చూడమని అడగరు. షేర్ చేసినప్పుడు OTP / పాస్‌వర్డ్ టైప్ చేయవద్దు." };
            var ctl = new CheckBox { Text = "Allow them to use my mouse and keyboard too", Bounds = new Rectangle(16, 206, 440, 24) };
            var yes = new Button { Text = "Accept", Bounds = new Rectangle(250, 250, 100, 34), DialogResult = DialogResult.OK };
            var no = new Button { Text = "Decline", Bounds = new Rectangle(360, 250, 100, 34), DialogResult = DialogResult.Cancel };
            f.Controls.AddRange(new Control[] { who, warn, ctl, yes, no }); f.AcceptButton = no; f.CancelButton = no;   // (Enter = Decline: no accident)
            var timer = new System.Windows.Forms.Timer { Interval = 110000 }; timer.Tick += (s, e) => { timer.Stop(); f.DialogResult = DialogResult.Cancel; f.Close(); }; timer.Start();
            var ok = f.ShowDialog(this) == DialogResult.OK; timer.Stop();
            var sid = Server.S(a, "sid"); var c = ctl.Checked;
            TopMost = false;
            Async(() => Server.Call("POST", "/api/desk/pc/answer", new Dictionary<string, object> { { "sid", sid }, { "accept", ok }, { "control", c } }));
        }

        void StartCapture()
        {
            if (captureThread != null && captureThread.IsAlive) return;
            captureThread = new Thread(() =>
            {
                byte[] last = null; var lastSent = DateTime.MinValue;
                while (running && liveSid != "")
                {
                    var t0 = DateTime.UtcNow;
                    try
                    {
                        int w, h;
                        var jpg = Win.Shot(1280, 55L, out w, out h);
                        bool same = last != null && last.Length == jpg.Length && last.SequenceEqual(jpg);
                        if (!same || (DateTime.UtcNow - lastSent).TotalSeconds > 5)
                        {
                            var r = Server.Frame(liveSid, jpg, w, h);
                            last = jpg; lastSent = DateTime.UtcNow;
                            if (Server.B(r, "stop")) { EndLocal(); break; }
                            if (r.ContainsKey("control")) { var c = Server.B(r, "control"); if (c != liveControl) { liveControl = c; Ui(() => bar.Show(liveWho, liveHelp, liveControl)); } }
                        }
                    }
                    catch { Thread.Sleep(1500); }
                    var spent = (int)(DateTime.UtcNow - t0).TotalMilliseconds;
                    Thread.Sleep(Math.Max(150, 800 - spent));
                }
            }) { IsBackground = true };
            captureThread.Start();
        }

        void EndLocal()
        {
            liveSid = ""; liveControl = false;
            Ui(() => { bar.Hide(); });
            Status("The viewing ended.");
        }

        void StopNow()
        {
            var sid = liveSid;
            EndLocal();
            if (sid != "") Async(() => Server.Call("POST", "/api/desk/pc/stop", new Dictionary<string, object> { { "sid", sid } }));
        }
    }
}
