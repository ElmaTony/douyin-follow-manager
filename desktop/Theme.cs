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

        bool highContrast;

        internal ThemeManager(Window window, string projectRoot, Func<bool> isClosed, Action onApplied) {
            this.window = window;
            this.root = projectRoot;
            this.isClosed = isClosed;
            this.onApplied = onApplied;
            mode = LoadThemeMode();
            highContrast = SystemParameters.HighContrast;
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
            if (disposed || isClosed()) return;
            bool contrastChanged = SystemParameters.HighContrast != highContrast;
            if (!contrastChanged && mode != "auto") return;
            if (contrastChanged || e.Category == UserPreferenceCategory.General || e.Category == UserPreferenceCategory.Color || e.Category == UserPreferenceCategory.VisualStyle || e.Category == UserPreferenceCategory.Accessibility) {
                window.Dispatcher.BeginInvoke(new Action(() => {
                    if (!disposed && !isClosed() && (mode == "auto" || SystemParameters.HighContrast != highContrast)) Apply(false);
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
                var serializer = new JavaScriptSerializer();
                Dictionary<string, object> prefs = null;
                if (File.Exists(file)) {
                    try {
                        prefs = serializer.Deserialize<Dictionary<string, object>>(File.ReadAllText(file, Encoding.UTF8));
                    } catch { }
                }
                if (prefs == null) prefs = new Dictionary<string, object>();
                prefs["theme"] = value;
                string tmp = file + "." + Guid.NewGuid().ToString("N") + ".tmp";
                try {
                    string json = serializer.Serialize(prefs);
                    File.WriteAllText(tmp, json, new UTF8Encoding(false));
                    for (int attempt = 0; attempt < 3; attempt++) {
                        try {
                            if (File.Exists(file)) File.Replace(tmp, file, null);
                            else File.Move(tmp, file);
                            break;
                        } catch (IOException) {
                            if (attempt >= 2) throw;
                            System.Threading.Thread.Sleep(35);
                        } catch (UnauthorizedAccessException) {
                            if (attempt >= 2) throw;
                            System.Threading.Thread.Sleep(35);
                        }
                    }
                } finally {
                    if (File.Exists(tmp)) File.Delete(tmp);
                }
            } catch { }
        }

        SolidColorBrush MakeBrush(string hex) {
            var color = (Color)ColorConverter.ConvertFromString(hex);
            var brush = new SolidColorBrush(color);
            brush.Freeze();
            return brush;
        }

        void SetBrush(string key, string hex) {
            window.Resources[key] = MakeBrush(hex);
        }

        void SetSystemSelectionBrushes(string activeFillHex, string activeInkHex, string inactiveFillHex, string inactiveInkHex) {
            window.Resources[SystemColors.HighlightBrushKey] = MakeBrush(activeFillHex);
            window.Resources[SystemColors.HighlightTextBrushKey] = MakeBrush(activeInkHex);
            window.Resources[SystemColors.InactiveSelectionHighlightBrushKey] = MakeBrush(inactiveFillHex);
            window.Resources[SystemColors.InactiveSelectionHighlightTextBrushKey] = MakeBrush(inactiveInkHex);
        }

        T Get<T>(string name) where T : FrameworkElement { return (T)window.FindName(name); }

        internal void Apply(bool save) {
            highContrast = SystemParameters.HighContrast;
            bool sysDark = IsSystemDark();
            isDark = mode == "dark" || (mode == "auto" && sysDark);
            if (isDark) {
                SetBrush("Paper", "#1D1916"); SetBrush("Sheet", "#27221E"); SetBrush("HeaderPaper", "#211C18"); SetBrush("Field", "#1A1613");
                SetBrush("PopupSurface", "#302924"); SetBrush("PopupEdge", "#5C4E42");
                SetBrush("SoftFill", "#342D27"); SetBrush("HoverSheet", "#3A3028"); SetBrush("Ink", "#F4EBDF"); SetBrush("MutedInk", "#C8BAAB");
                SetBrush("HeaderInk", "#E3D4C3"); SetBrush("Edge", "#4A3E34"); SetBrush("Rule", "#3B3129"); SetBrush("AltRow", "#2C2621");
                SetBrush("ButtonEdge", "#5E5043"); SetBrush("Accent", "#E8A489"); SetBrush("AccentHover", "#F2B9A1"); SetBrush("OnAccent", "#2C150E");
                SetBrush("ClayWash", "#432F26"); SetBrush("NavActiveEdge", "#734B3B"); SetBrush("SoftAccent", "#C98B6F");
                SetBrush("HeroInk", "#FFF8EA"); SetBrush("HeroQuiet", "#F2DFC9");
                SetBrush("HeroComplete", "#FFE4A8"); SetBrush("HeroHeld", "#F3A85E"); SetBrush("HeroPending", "#C9967D"); SetBrush("HeroTrack", "#7E503D");
                SetBrush("SageWash", "#2D392A"); SetBrush("SageInk", "#B9CFA8"); SetBrush("SageEdge", "#4A6145");
                SetBrush("Caution", "#E8BA72"); SetBrush("CautionWash", "#382C1C"); SetBrush("CautionEdge", "#6B522E");
                SetBrush("Danger", "#F09B82"); SetBrush("DangerWash", "#452820"); SetBrush("DangerHover", "#553127"); SetBrush("DangerEdge", "#8A4F3E");
                SetBrush("ArtFrameEdge", "#30F5E6D3");
                SetBrush("LogRim", "#151210"); SetBrush("LogRimEdge", "#4A3E34"); SetBrush("LogField", "#1C1815"); SetBrush("LogInk", "#F3EADF"); SetBrush("LogMuted", "#AEA08F");
                SetBrush("LogAccent", "#E8A489"); SetBrush("LogToolHover", "#2C2621");
                SetBrush("SelectionInk", "#FFF5E8"); SetBrush("SelectionFill", "#4E372A");
                SetBrush("InactiveSelectionInk", "#EDE0D2"); SetBrush("InactiveSelectionFill", "#392C24");
                SetBrush("ScrollTrack", "#1B1714"); SetBrush("ScrollThumb", "#55483D"); SetBrush("ScrollThumbHover", "#6F5F51");
                window.Resources["ShadowColor"] = (Color)ColorConverter.ConvertFromString("#000000");
                SetSystemSelectionBrushes("#4E372A", "#FFF5E8", "#392C24", "#EDE0D2");

                var veil = new LinearGradientBrush { StartPoint = new Point(0.5, 0), EndPoint = new Point(0.5, 1) };
                veil.GradientStops.Add(new GradientStop((Color)ColorConverter.ConvertFromString("#2E18100B"), 0));
                veil.GradientStops.Add(new GradientStop((Color)ColorConverter.ConvertFromString("#3A18100B"), 0.62));
                veil.GradientStops.Add(new GradientStop((Color)ColorConverter.ConvertFromString("#6218110D"), 1));
                veil.Freeze(); window.Resources["ArtVeil"] = veil;

                var clay = new LinearGradientBrush { StartPoint = new Point(0, 0.9), EndPoint = new Point(1, 0.1) };
                clay.GradientStops.Add(new GradientStop((Color)ColorConverter.ConvertFromString("#5A2B20"), 0));
                clay.GradientStops.Add(new GradientStop((Color)ColorConverter.ConvertFromString("#793827"), 0.52));
                clay.GradientStops.Add(new GradientStop((Color)ColorConverter.ConvertFromString("#88432E"), 1));
                clay.Freeze(); window.Resources["FiredClay"] = clay;
            } else {
                SetBrush("Paper", "#F4F0E7"); SetBrush("Sheet", "#FFFCF5"); SetBrush("HeaderPaper", "#FCF9F1"); SetBrush("Field", "#FFFEF9");
                SetBrush("PopupSurface", "#FFFEF9"); SetBrush("PopupEdge", "#D4C6B4");
                SetBrush("SoftFill", "#F1EBDF"); SetBrush("HoverSheet", "#FCF3E7"); SetBrush("Ink", "#302A25"); SetBrush("MutedInk", "#685C50");
                SetBrush("HeaderInk", "#55473E"); SetBrush("Edge", "#DCD2C2"); SetBrush("Rule", "#E9E1D5"); SetBrush("AltRow", "#F8F4EC");
                SetBrush("ButtonEdge", "#C7B8A6"); SetBrush("Accent", "#9D422E"); SetBrush("AccentHover", "#863625"); SetBrush("OnAccent", "#FFF8E9");
                SetBrush("ClayWash", "#F3E2D6"); SetBrush("NavActiveEdge", "#E0BFA9"); SetBrush("SoftAccent", "#B77558");
                SetBrush("HeroInk", "#FFFAED"); SetBrush("HeroQuiet", "#FBECDC");
                SetBrush("HeroComplete", "#FFF2CB"); SetBrush("HeroHeld", "#F7B26E"); SetBrush("HeroPending", "#C0947E"); SetBrush("HeroTrack", "#AF765E");
                SetBrush("SageWash", "#E8EBE0"); SetBrush("SageInk", "#4F6248"); SetBrush("SageEdge", "#C1D0B8");
                SetBrush("Caution", "#86541E"); SetBrush("CautionWash", "#F7ECDA"); SetBrush("CautionEdge", "#E2C9A2");
                SetBrush("Danger", "#903826"); SetBrush("DangerWash", "#F8E9E1"); SetBrush("DangerHover", "#F2DCD0"); SetBrush("DangerEdge", "#D8AA99");
                SetBrush("ArtFrameEdge", "#18302418");
                SetBrush("LogRim", "#3B322C"); SetBrush("LogRimEdge", "#3B322C"); SetBrush("LogField", "#27231F"); SetBrush("LogInk", "#F4EBDB"); SetBrush("LogMuted", "#C3B6A3");
                SetBrush("LogAccent", "#E9AE8D"); SetBrush("LogToolHover", "#362F29");
                SetBrush("SelectionInk", "#352A22"); SetBrush("SelectionFill", "#EBD6C5");
                SetBrush("InactiveSelectionInk", "#4A3E35"); SetBrush("InactiveSelectionFill", "#F0E5D9");
                SetBrush("ScrollTrack", "#EFE8DC"); SetBrush("ScrollThumb", "#CFC2B0"); SetBrush("ScrollThumbHover", "#B5A48E");
                window.Resources["ShadowColor"] = (Color)ColorConverter.ConvertFromString("#2B1E12");
                SetSystemSelectionBrushes("#EBD6C5", "#352A22", "#F0E5D9", "#4A3E35");

                var veil = new LinearGradientBrush { StartPoint = new Point(0.5, 0), EndPoint = new Point(0.5, 1) };
                veil.GradientStops.Add(new GradientStop((Color)ColorConverter.ConvertFromString("#08C49C70"), 0));
                veil.GradientStops.Add(new GradientStop((Color)ColorConverter.ConvertFromString("#18C49C70"), 1));
                veil.Freeze(); window.Resources["ArtVeil"] = veil;

                var clay = new LinearGradientBrush { StartPoint = new Point(0, 0.9), EndPoint = new Point(1, 0.1) };
                clay.GradientStops.Add(new GradientStop((Color)ColorConverter.ConvertFromString("#783A2B"), 0));
                clay.GradientStops.Add(new GradientStop((Color)ColorConverter.ConvertFromString("#994630"), 0.52));
                clay.GradientStops.Add(new GradientStop((Color)ColorConverter.ConvertFromString("#A7543B"), 1));
                clay.Freeze(); window.Resources["FiredClay"] = clay;
            }
            string label = mode == "light" ? "浅色宣纸" : mode == "dark" ? "深色松烟" : "跟随系统";
            string effectiveDesc = mode == "auto" ? ("跟随系统，当前" + (isDark ? "深色松烟" : "浅色宣纸")) : label;
            string iconPath = mode == "light"
                ? "M7,3.6 A3.4,3.4 0 1 0 7,10.4 A3.4,3.4 0 1 0 7,3.6 Z M7,1 V2.2 M7,11.8 V13 M1,7 H2.2 M11.8,7 H13 M2.7,2.7 L3.6,3.6 M10.4,10.4 L11.3,11.3 M11.3,2.7 L10.4,3.6 M3.6,10.4 L2.7,11.3"
                : mode == "dark"
                    ? "M10.8,9.2 A5,5 0 1 1 5.5,2 A4,4 0 0 0 10.8,9.2 Z"
                    : "M7,1 A6,6 0 1 0 7,13 A6,6 0 1 0 7,1 Z";
            string fillPath = mode == "light"
                ? "M7,4.8 A2.2,2.2 0 1 0 7,9.2 A2.2,2.2 0 1 0 7,4.8 Z"
                : mode == "dark"
                    ? "M10.8,9.2 A5,5 0 1 1 5.5,2 A4,4 0 0 0 10.8,9.2 Z"
                    : "M7,1 A6,6 0 0 0 7,13 Z";
            Get<TextBlock>("ThemeLabel").Text = label;
            Get<System.Windows.Shapes.Path>("ThemeIcon").Data = Geometry.Parse(iconPath);
            var iconFill = window.FindName("ThemeIconFill") as System.Windows.Shapes.Path;
            if (iconFill != null) {
                iconFill.Data = Geometry.Parse(fillPath);
                iconFill.Opacity = mode == "light" ? 0.35 : 0.92;
            }
            Get<Button>("ThemeToggle").ToolTip = "当前主题：" + effectiveDesc + "（点击切换：跟随系统 / 浅色宣纸 / 深色松烟）";
            if (save) SaveThemeMode(mode);
            if (new WindowInteropHelper(window).Handle != IntPtr.Zero) TintCaption();
            ApplyPaperFinish();
            if (onApplied != null) onApplied();
        }

        [DllImport("dwmapi.dll")]
        static extern int DwmSetWindowAttribute(IntPtr hwnd, int attribute, ref int value, int size);

        void TintCaption() {
            var hwnd = new WindowInteropHelper(window).Handle;
            if (hwnd == IntPtr.Zero) return;
            if (SystemParameters.HighContrast) {
                // 高对比度模式下将 DWM 标题栏与边框颜色重置为系统默认，避免残留自定义主题色。
                int darkOff = 0;
                int defaultColor = unchecked((int)0xFFFFFFFF);
                DwmSetWindowAttribute(hwnd, 20, ref darkOff, sizeof(int));
                DwmSetWindowAttribute(hwnd, 34, ref defaultColor, sizeof(int));
                DwmSetWindowAttribute(hwnd, 35, ref defaultColor, sizeof(int));
                DwmSetWindowAttribute(hwnd, 36, ref defaultColor, sizeof(int));
                return;
            }
            // Windows 11 识别沉浸式深色标题栏、边框色、标题栏底色与文字颜色；旧版 Windows 保留系统窗口框。
            int dark = isDark ? 1 : 0;
            DwmSetWindowAttribute(hwnd, 20, ref dark, sizeof(int));
            SetFrameColor(hwnd, 34, "Edge");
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
            int maxAlpha = isDark ? 8 : 9;
            for (int p = 0; p < alpha.Length; p += 4) {
                bool bright = random.Next(2) == 0;
                if (isDark) {
                    // 深色松烟使用暖象牙与深墨微粒，避免纯白颗粒在暖底上泛冷灰。
                    alpha[p] = bright ? (byte)214 : (byte)7;
                    alpha[p + 1] = bright ? (byte)232 : (byte)9;
                    alpha[p + 2] = bright ? (byte)245 : (byte)12;
                } else {
                    // 浅色宣纸使用温润米白与茶褐纤维微粒。
                    alpha[p] = bright ? (byte)244 : (byte)28;
                    alpha[p + 1] = bright ? (byte)250 : (byte)36;
                    alpha[p + 2] = bright ? (byte)255 : (byte)46;
                }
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
                var glow = new RadialGradientBrush {
                    Center = new Point(0.86, 0.16), GradientOrigin = new Point(0.86, 0.16), RadiusX = 0.52, RadiusY = 0.88
                };
                glow.GradientStops.Add(new GradientStop(isDark ? Color.FromArgb(44, 255, 204, 152) : Color.FromArgb(36, 255, 224, 180), 0));
                glow.GradientStops.Add(new GradientStop(Color.FromArgb(0, 255, 210, 160), 1));
                glow.Freeze();
                drawing.DrawRectangle(glow, null, panel);
                drawing.DrawRectangle(grain, null, panel);
                var lineBrush = new SolidColorBrush(isDark ? Color.FromArgb(32, 255, 224, 188) : Color.FromArgb(36, 255, 234, 202));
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
