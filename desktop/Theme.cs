using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Web.Script.Serialization;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Interop;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using Microsoft.Win32;

namespace FollowDesk {
    // 集中管理浅色宣纸 / 深色松烟主题色板、DWM 标题栏、宣纸底纹及偏好持久化。
    internal sealed class ThemeManager : IDisposable {
        readonly Window window;
        readonly string root;
        readonly Action onApplied;
        readonly Func<bool> isClosed;
        string mode = "auto";
        bool isDark;
        bool disposed;

        internal ThemeManager(Window window, string projectRoot, Func<bool> isClosed, Action onApplied) {
            this.window = window;
            this.root = projectRoot;
            this.isClosed = isClosed;
            this.onApplied = onApplied;
            mode = LoadThemeMode();
            SystemEvents.UserPreferenceChanged += OnUserPreferenceChanged;
            window.SourceInitialized += OnSourceInitialized;
        }

        internal bool IsDark { get { return isDark; } }
        internal string Mode { get { return mode; } }

        internal void Cycle() {
            bool sysDark = IsSystemDark();
            string[] order = sysDark ? new[] { "auto", "light", "dark" } : new[] { "auto", "dark", "light" };
            int idx = Array.IndexOf(order, mode);
            mode = order[(idx + 1) % order.Length];
            Apply(true);
        }

        void OnSourceInitialized(object sender, EventArgs e) {
            TintCaption();
        }

        void OnUserPreferenceChanged(object sender, UserPreferenceChangedEventArgs e) {
            if (disposed || mode != "auto" || isClosed()) return;
            if (e.Category == UserPreferenceCategory.General || e.Category == UserPreferenceCategory.Color || e.Category == UserPreferenceCategory.VisualStyle) {
                window.Dispatcher.BeginInvoke(new Action(() => {
                    if (!disposed && !isClosed() && mode == "auto") Apply(false);
                }));
            }
        }

        static bool IsSystemDark() {
            try {
                object val = Registry.GetValue(@"HKEY_CURRENT_USER\Software\Microsoft\Windows\CurrentVersion\Themes\Personalize", "AppsUseLightTheme", 1);
                if (val is int) return (int)val == 0;
                return false;
            } catch { return false; }
        }

        string UiPrefsPath() { return Path.Combine(root, "data", "ui_prefs.json"); }

        string LoadThemeMode() {
            try {
                string file = UiPrefsPath();
                if (!File.Exists(file)) return "auto";
                var obj = new JavaScriptSerializer().Deserialize<Dictionary<string, object>>(File.ReadAllText(file, Encoding.UTF8));
                if (obj != null && obj.ContainsKey("theme")) {
                    string val = Convert.ToString(obj["theme"], CultureInfo.InvariantCulture);
                    if (val == "light" || val == "dark" || val == "auto") return val;
                }
            } catch { }
            return "auto";
        }

        void SaveThemeMode(string value) {
            try {
                string file = UiPrefsPath();
                Directory.CreateDirectory(Path.GetDirectoryName(file));
                string tmp = file + "." + Guid.NewGuid().ToString("N") + ".tmp";
                try {
                    string json = new JavaScriptSerializer().Serialize(new Dictionary<string, string> { { "theme", value } });
                    File.WriteAllText(tmp, json, new UTF8Encoding(false));
                    if (File.Exists(file)) File.Replace(tmp, file, null);
                    else File.Move(tmp, file);
                } finally {
                    if (File.Exists(tmp)) File.Delete(tmp);
                }
            } catch { }
        }

        void SetBrush(string key, string hex) {
            var color = (Color)ColorConverter.ConvertFromString(hex);
            var brush = new SolidColorBrush(color);
            brush.Freeze();
            window.Resources[key] = brush;
        }

        T Get<T>(string name) where T : FrameworkElement { return (T)window.FindName(name); }

        internal void Apply(bool save) {
            isDark = mode == "dark" || (mode == "auto" && IsSystemDark());
            if (isDark) {
                SetBrush("Paper", "#1E1A16"); SetBrush("Sheet", "#27221E"); SetBrush("HeaderPaper", "#221D19"); SetBrush("Field", "#1A1613");
                SetBrush("SoftFill", "#342D27"); SetBrush("HoverSheet", "#382E26"); SetBrush("Ink", "#F3EADF"); SetBrush("MutedInk", "#C8BAAB");
                SetBrush("HeaderInk", "#E3D4C3"); SetBrush("Edge", "#4A3E34"); SetBrush("Rule", "#3B3129"); SetBrush("AltRow", "#2C2621");
                SetBrush("ButtonEdge", "#5A4C40"); SetBrush("Accent", "#E8A489"); SetBrush("AccentHover", "#F2B9A1"); SetBrush("OnAccent", "#2C150E");
                SetBrush("ClayWash", "#432F26"); SetBrush("SoftAccent", "#C98B6F"); SetBrush("HeroInk", "#FFF8EA"); SetBrush("HeroQuiet", "#F2DFC9");
                SetBrush("HeroComplete", "#FFE4A8"); SetBrush("HeroHeld", "#F3A85E"); SetBrush("HeroPending", "#C9967D"); SetBrush("HeroTrack", "#7E503D");
                SetBrush("SageWash", "#2D392A"); SetBrush("SageInk", "#B9CFA8"); SetBrush("Caution", "#E8BA72"); SetBrush("CautionWash", "#3B301F");
                SetBrush("Danger", "#F09B82"); SetBrush("DangerWash", "#452820"); SetBrush("DangerEdge", "#844B3B"); SetBrush("ArtVeil", "#24180F0A");
                SetBrush("LogRim", "#151210"); SetBrush("LogField", "#1C1815"); SetBrush("LogInk", "#F3EADF"); SetBrush("LogMuted", "#AEA08F");
                SetBrush("LogAccent", "#E8A489"); SetBrush("LogToolHover", "#2C2621"); SetBrush("SelectionInk", "#FFF5E8"); SetBrush("SelectionFill", "#4B3529");
                SetBrush("ScrollTrack", "#1B1714"); SetBrush("ScrollThumb", "#55483D"); SetBrush("ScrollThumbHover", "#6F5F51");
                var clay = new LinearGradientBrush { StartPoint = new Point(0, 0.9), EndPoint = new Point(1, 0.1) };
                clay.GradientStops.Add(new GradientStop((Color)ColorConverter.ConvertFromString("#5A2B20"), 0));
                clay.GradientStops.Add(new GradientStop((Color)ColorConverter.ConvertFromString("#773726"), 0.52));
                clay.GradientStops.Add(new GradientStop((Color)ColorConverter.ConvertFromString("#84412D"), 1));
                clay.Freeze(); window.Resources["FiredClay"] = clay;
            } else {
                SetBrush("Paper", "#F4F0E7"); SetBrush("Sheet", "#FFFCF5"); SetBrush("HeaderPaper", "#FCF9F1"); SetBrush("Field", "#FFFEF9");
                SetBrush("SoftFill", "#F1EBDF"); SetBrush("HoverSheet", "#FCF3E7"); SetBrush("Ink", "#302A25"); SetBrush("MutedInk", "#685C50");
                SetBrush("HeaderInk", "#55473E"); SetBrush("Edge", "#DCD2C2"); SetBrush("Rule", "#E9E1D5"); SetBrush("AltRow", "#F8F4EC");
                SetBrush("ButtonEdge", "#C9BBAB"); SetBrush("Accent", "#9D422E"); SetBrush("AccentHover", "#863625"); SetBrush("OnAccent", "#FFF8E9");
                SetBrush("ClayWash", "#F3E2D6"); SetBrush("SoftAccent", "#B77558"); SetBrush("HeroInk", "#FFFAED"); SetBrush("HeroQuiet", "#FBECDC");
                SetBrush("HeroComplete", "#FFF2CB"); SetBrush("HeroHeld", "#F7B26E"); SetBrush("HeroPending", "#C0947E"); SetBrush("HeroTrack", "#AF765E");
                SetBrush("SageWash", "#E8EBE0"); SetBrush("SageInk", "#4F6248"); SetBrush("Caution", "#86541E"); SetBrush("CautionWash", "#F7ECDA");
                SetBrush("Danger", "#903826"); SetBrush("DangerWash", "#F8E9E1"); SetBrush("DangerEdge", "#D8AA99"); SetBrush("ArtVeil", "#14C49C70");
                SetBrush("LogRim", "#3B322C"); SetBrush("LogField", "#27231F"); SetBrush("LogInk", "#F4EBDB"); SetBrush("LogMuted", "#C3B6A3");
                SetBrush("LogAccent", "#E9AE8D"); SetBrush("LogToolHover", "#362F29"); SetBrush("SelectionInk", "#352A22"); SetBrush("SelectionFill", "#EBD6C5");
                SetBrush("ScrollTrack", "#EFE8DC"); SetBrush("ScrollThumb", "#CFC2B0"); SetBrush("ScrollThumbHover", "#B5A48E");
                var clay = new LinearGradientBrush { StartPoint = new Point(0, 0.9), EndPoint = new Point(1, 0.1) };
                clay.GradientStops.Add(new GradientStop((Color)ColorConverter.ConvertFromString("#783A2B"), 0));
                clay.GradientStops.Add(new GradientStop((Color)ColorConverter.ConvertFromString("#994630"), 0.52));
                clay.GradientStops.Add(new GradientStop((Color)ColorConverter.ConvertFromString("#A7543B"), 1));
                clay.Freeze(); window.Resources["FiredClay"] = clay;
            }
            string label = mode == "light" ? "浅色宣纸" : mode == "dark" ? "深色松烟" : "跟随系统";
            string iconPath = mode == "light"
                ? "M7,3.5 A3.5,3.5 0 1 0 7,10.5 A3.5,3.5 0 1 0 7,3.5 Z M7,1 V2.2 M7,11.8 V13 M1,7 H2.2 M11.8,7 H13 M2.7,2.7 L3.6,3.6 M10.4,10.4 L11.3,11.3 M11.3,2.7 L10.4,3.6 M3.6,10.4 L2.7,11.3"
                : mode == "dark"
                    ? "M10.8,9.2 A5,5 0 1 1 5.5,2 A4,4 0 0 0 10.8,9.2 Z"
                    : "M7,1 A6,6 0 1 0 7,13 A6,6 0 1 0 7,1 Z M7,1 V13";
            Get<TextBlock>("ThemeLabel").Text = label;
            Get<System.Windows.Shapes.Path>("ThemeIcon").Data = Geometry.Parse(iconPath);
            Get<Button>("ThemeToggle").ToolTip = "当前主题：" + label + "（点击切换：跟随系统 / 浅色宣纸 / 深色松烟）";
            if (save) SaveThemeMode(mode);
            if (new WindowInteropHelper(window).Handle != IntPtr.Zero) TintCaption();
            ApplyPaperFinish();
            if (onApplied != null) onApplied();
        }

        [DllImport("dwmapi.dll")]
        static extern int DwmSetWindowAttribute(IntPtr hwnd, int attribute, ref int value, int size);

        void TintCaption() {
            if (SystemParameters.HighContrast) return;
            var hwnd = new WindowInteropHelper(window).Handle;
            if (hwnd == IntPtr.Zero) return;
            // Windows 11 识别沉浸式深色标题栏、标题栏底色与文字颜色；旧版 Windows 保留系统窗口框。
            int dark = isDark ? 1 : 0;
            DwmSetWindowAttribute(hwnd, 20, ref dark, sizeof(int));
            SetFrameColor(hwnd, 35, "HeaderPaper");
            SetFrameColor(hwnd, 36, "Ink");
        }

        void SetFrameColor(IntPtr hwnd, int attribute, string key) {
            var c = ((SolidColorBrush)window.FindResource(key)).Color;
            int color = c.R | (c.G << 8) | (c.B << 16);
            DwmSetWindowAttribute(hwnd, attribute, ref color, sizeof(int));
        }

        void ApplyPaperFinish() {
            if (SystemParameters.HighContrast) {
                Get<Grid>("PaperPage").Background = (Brush)window.FindResource("Paper");
                Get<Border>("ProgressCard").Background = (Brush)window.FindResource("FiredClay");
                return;
            }
            const int size = 160;
            var alpha = new byte[size * size * 4];
            var random = new Random(2719);
            int maxAlpha = isDark ? 7 : 9;
            for (int p = 0; p < alpha.Length; p += 4) {
                byte tone = random.Next(2) == 0 ? (byte)0 : (byte)255;
                alpha[p] = tone; alpha[p + 1] = tone; alpha[p + 2] = tone;
                alpha[p + 3] = (byte)random.Next(1, maxAlpha);
            }
            var bitmap = BitmapSource.Create(size, size, 96, 96, PixelFormats.Bgra32, null, alpha, size * 4);
            bitmap.Freeze();
            var bounds = new Rect(0, 0, size, size);
            var grain = new ImageBrush(bitmap) { TileMode = TileMode.Tile, ViewportUnits = BrushMappingMode.Absolute, Viewport = bounds };
            grain.Freeze();
            var paper = new DrawingGroup();
            using (var drawing = paper.Open()) {
                drawing.DrawRectangle((Brush)window.FindResource("Paper"), null, bounds);
                drawing.DrawRectangle(grain, null, bounds);
            }
            paper.Freeze();
            var paperBrush = new DrawingBrush(paper) { TileMode = TileMode.Tile, ViewportUnits = BrushMappingMode.Absolute, Viewport = bounds };
            paperBrush.Freeze();
            Get<Grid>("PaperPage").Background = paperBrush;

            var panel = new Rect(0, 0, 640, 146);
            var print = new DrawingGroup() { ClipGeometry = new RectangleGeometry(panel) };
            using (var drawing = print.Open()) {
                drawing.DrawRectangle((Brush)window.FindResource("FiredClay"), null, panel);
                drawing.DrawRectangle(grain, null, panel);
                var lineBrush = new SolidColorBrush(isDark ? Color.FromArgb(26, 255, 222, 184) : Color.FromArgb(33, 255, 233, 199));
                lineBrush.Freeze();
                var fineLine = new Pen(lineBrush, 0.75);
                fineLine.Freeze();
                for (int i = 0; i < 18; i++) {
                    double x = 244 + i * 7.4;
                    var curve = new StreamGeometry();
                    using (var path = curve.Open()) {
                        path.BeginFigure(new Point(x, 154), false, false);
                        path.BezierTo(new Point(x + 118, 80), new Point(x + 24, 8), new Point(x + 205, -13), true, false);
                    }
                    curve.Freeze();
                    drawing.DrawGeometry(null, fineLine, curve);
                }
            }
            print.Freeze();
            var ink = new DrawingBrush(print) { ViewboxUnits = BrushMappingMode.Absolute, Viewbox = panel, Stretch = Stretch.Fill };
            ink.Freeze();
            Get<Border>("ProgressCard").Background = ink;
        }

        public void Dispose() {
            if (disposed) return;
            disposed = true;
            SystemEvents.UserPreferenceChanged -= OnUserPreferenceChanged;
            window.SourceInitialized -= OnSourceInitialized;
        }
    }
}
