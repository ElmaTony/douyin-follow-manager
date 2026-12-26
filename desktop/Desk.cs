using System;
using System.Collections.Concurrent;
using System.Collections.Generic;
using System.Collections.ObjectModel;
using System.Collections.Specialized;
using System.ComponentModel;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Security.Cryptography;
using System.Text;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows;
using System.Windows.Controls;
using System.Windows.Data;
using System.Windows.Input;
using System.Windows.Markup;
using System.Windows.Media;
using System.Windows.Media.Imaging;
using System.Windows.Threading;
using Microsoft.Win32;

[assembly: AssemblyVersion("0.6.2.0")]
[assembly: AssemblyTitle("关序")]
[assembly: AssemblyProduct("关序")]
[assembly: AssemblyDescription("关注迁移与审阅工具")]

namespace FollowDesk {
    public sealed class LedgerRow {
        public int Id {get;set;} public string Name {get;set;} public string Account {get;set;}
        public string Main {get;set;} public string Alt {get;set;} public string Note {get;set;}
        public bool Done {get;set;} public bool Held {get;set;} public bool Retryable {get;set;} public bool Pending {get;set;}
        public string MainLabel {get {return Main=="done" ? "已关注" : Main=="already" ? "原已关注" : Label(Main);}}
        public string AltLabel {get {return Alt=="done" ? "已取关" : Label(Alt);}}
        public string MainTone {get {return Tone(Main);}}
        public string AltTone {get {return Tone(Alt);}}
        static string Tone(string s) {
            switch(s) {
                case "done": case "already": return "Done";
                case "skip_restricted": case "skip_protected": case "risk_paused": case "skip_not_following": return "Warn";
                case "id_check_fail": case "skip_id_fail": case "skip_unknown": case "follow_fail": case "unfollow_fail": return "Error";
                default: return "Pending";
            }
        }
        static string Label(string s) {
            switch(s) {
                case "skip_restricted": return "受限保留";
                case "skip_protected": return "名单拦截";
                case "skip_not_following": return "已未关注";
                case "risk_paused": return "已暂停";
                case "id_check_fail": case "skip_id_fail": return "身份待核对";
                case "skip_unknown": return "待人工复核";
                case "follow_fail": case "unfollow_fail": return "复查失败";
                case "": case null: return "待处理";
                default: return s;
            }
        }
    }
    public sealed class Snapshot { public string date {get;set;} public int count {get;set;} }
    public sealed class AccountInspect {
        public string role {get;set;} public bool alreadyBound {get;set;}
        public string short_id {get;set;} public string sec_uid {get;set;}
        public string nickname {get;set;} public string douyin_id {get;set;}
    }
    public sealed class Overview {
        public LedgerRow[] ledger {get;set;} public Snapshot snapshot {get;set;} public bool canCompare {get;set;}
        public Dictionary<string,int?> galleries {get;set;} public string report {get;set;}
        public string mainOwner {get;set;} public string altOwner {get;set;}
        public int? registry {get;set;} public int refollowAlerts {get;set;} public int? keepCount {get;set;} public string[] warnings {get;set;}
    }
    internal sealed class BulkObservableCollection<T> : ObservableCollection<T> {
        internal void ResetWith(IEnumerable<T> items) {
            CheckReentrancy();
            Items.Clear();
            if(items!=null) {
                foreach(var item in items) Items.Add(item);
            }
            OnPropertyChanged(new PropertyChangedEventArgs("Count"));
            OnPropertyChanged(new PropertyChangedEventArgs("Item[]"));
            OnCollectionChanged(new NotifyCollectionChangedEventArgs(NotifyCollectionChangedAction.Reset));
        }
    }
    internal sealed class Desk {
        public readonly Window Window;
        readonly string root;
        readonly TaskRunner runner, reader, galleryRunner;
        readonly ThemeManager theme;
        readonly ConcurrentQueue<string> lines = new ConcurrentQueue<string>();
        readonly BulkObservableCollection<LedgerRow> ledgerItems = new BulkObservableCollection<LedgerRow>();
        readonly ListCollectionView ledgerView;
        readonly DispatcherTimer timer = new DispatcherTimer { Interval=TimeSpan.FromMilliseconds(120) };
        readonly DispatcherTimer copyResetTimer = new DispatcherTimer { Interval=TimeSpan.FromMilliseconds(1600) };
        readonly DispatcherTimer ledgerNoticeTimer = new DispatcherTimer { Interval=TimeSpan.FromMilliseconds(1600) };
        readonly List<Button> localButtons = new List<Button>();
        readonly List<Button> exclusiveButtons = new List<Button>();
        readonly Dictionary<string,string> galleryButtons = new Dictionary<string,string> {{"Review","review"},{"Stale","stale"},{"Suspect","suspect"}};
        Overview data;
        Task activeRefresh;
        string statusFilterMode = "all";
        bool syncingStatusFilter;
        string searchQuery = "";
        string lastStatusText = "就绪";
        bool busy, refreshing, refreshPending, stopping, galleryOpen, galleryStopping, closeRequested, windowClosed;
        internal Desk(string projectRoot) {
            root=projectRoot; runner=new TaskRunner(root); reader=new TaskRunner(root); galleryRunner=new TaskRunner(root);
            using(var stream=Assembly.GetExecutingAssembly().GetManifestResourceStream("FollowDesk.Window")) Window=(Window)XamlReader.Load(stream);
            using(var stream=Assembly.GetExecutingAssembly().GetManifestResourceStream("FollowDesk.Icon")) {
                var icon=new IconBitmapDecoder(stream,BitmapCreateOptions.PreservePixelFormat,BitmapCacheOption.OnLoad);
                Window.Icon=icon.Frames.OrderByDescending(frame=>frame.PixelWidth).First();
            }
            var workArea=SystemParameters.WorkArea;
            Window.MinWidth=Math.Min(Window.MinWidth,workArea.Width);
            Window.MinHeight=Math.Min(Window.MinHeight,workArea.Height);
            Window.Width=Math.Max(Window.MinWidth,Math.Min(Window.Width,workArea.Width-20));
            Window.Height=Math.Max(Window.MinHeight,Math.Min(Window.Height,workArea.Height-22));
            theme=new ThemeManager(Window,root,()=>windowClosed,()=>Status(lastStatusText));
            theme.Apply(false);
            LoadArtwork();
            Get<Button>("ThemeToggle").Click+=(s,e)=>theme.Cycle();
            foreach(var name in new [] {"Home","Ledger","Actions","Log"}) {
                var nav=Get<RadioButton>("Nav"+name);
                nav.Checked+=(s,e)=>Page(name);
            }
            foreach(var entry in galleryButtons) {
                string role=entry.Value;
                Get<Button>(entry.Key).Click+=async(s,e)=>{
                    if(busy || galleryOpen || refreshing) return;
                    try { await RunGallery("打开审阅画廊",role); } catch(Exception ex) { Message(ex.Message); }
                };
            }
            LocalButton("Check",()=>Run("项目自检","check"));
            LocalButton("Compare",()=>Run("快照变化对比","diff"));
            LocalButton("ResetHeld",()=>Run("重置异常挂起记录","reset-held"));
            LocalButton("ViewKeep",()=>Run("查看永久保留名单","keep","list","--all"));
            ExclusiveButton("Rebuild",()=>Run("重建三个画廊",true,"gallery","all"));
            ExclusiveButton("Online",()=>Confirm("更新审阅数据？","将使用大号读取关注列表和作品，核验后更新本地快照和三个画廊。关注较多时可能需要较长时间。")
                ? Run("在线更新审阅数据",true,"refresh") : Task.FromResult(0));
            ExclusiveButton("Registry",()=>Run("刷新大号取关登记表",true,"registry"));
            ExclusiveButton("AcceptRefollow",()=>Confirm("确认保留重新关注的账号？","将把当前重新出现在大号关注中的账号从取关登记表移出，后续不再提醒或拦截。")
                ? Run("确认重新关注账号",true,"accept-refollow","--all") : Task.FromResult(0));
            ExclusiveButton("Transfer",()=>Confirm("开始增量迁移？","将核对当前登录的两个账号，执行大号关注和小号取关。")
                ? Run("增量迁移",true,"transfer") : Task.FromResult(0));
            LocalButton("Preview",()=>ListAction("Preview"));
            ExclusiveButton("ImportKeep",()=>ListAction("Keep"));
            foreach(var name in new[]{"Dry","Execute"}) {
                string action=name; ExclusiveButton(name,()=>ListAction(action));
            }
            ExclusiveButton("BindMain",()=>BindAccount("main"));
            ExclusiveButton("BindAlt",()=>BindAccount("alt"));
            Get<Button>("Browse").Click+=(s,e)=>{
                var dialog=new OpenFileDialog {Filter="决定名单与清单 (*.txt;*.tsv;*.csv)|*.txt;*.tsv;*.csv|所有文件 (*.*)|*.*",CheckFileExists=true};
                if(dialog.ShowDialog(Window)==true) Get<TextBox>("ListFile").Text=dialog.FileName;
            };
            var listFileBox=Get<TextBox>("ListFile");
            listFileBox.TextChanged+=(s,e)=>{
                bool empty=String.IsNullOrEmpty(listFileBox.Text);
                Get<TextBlock>("ListFileHint").Visibility=empty?Visibility.Visible:Visibility.Collapsed;
                Get<Button>("ClearListFile").Visibility=empty?Visibility.Collapsed:Visibility.Visible;
            };
            Get<Button>("ClearListFile").Click+=(s,e)=>{
                listFileBox.Clear();
                listFileBox.Focus();
            };
            listFileBox.PreviewKeyDown+=(s,e)=>{
                if(e.Key==Key.Escape && !String.IsNullOrEmpty(listFileBox.Text)) {
                    listFileBox.Clear();
                    e.Handled=true;
                }
            };
            var limitBox=Get<TextBox>("Limit");
            limitBox.PreviewKeyDown+=(s,e)=>{
                if(e.Key==Key.Escape && !String.IsNullOrEmpty(limitBox.Text)) {
                    limitBox.Clear();
                    e.Handled=true;
                }
            };
            listFileBox.PreviewDragOver+=(s,e)=>{
                if(!e.Data.GetDataPresent(DataFormats.FileDrop)) return;
                var files=e.Data.GetData(DataFormats.FileDrop) as string[];
                if(files!=null && files.Length>0 && File.Exists(files[0])) { e.Effects=DragDropEffects.Copy; }
                else { e.Effects=DragDropEffects.None; }
                e.Handled=true;
            };
            listFileBox.PreviewDrop+=(s,e)=>{
                if(!e.Data.GetDataPresent(DataFormats.FileDrop)) return;
                var files=e.Data.GetData(DataFormats.FileDrop) as string[];
                if(files!=null && files.Length>0 && File.Exists(files[0])) { listFileBox.Text=files[0]; }
                e.Handled=true;
            };
            Get<Button>("Refresh").Click+=async(s,e)=>await Refresh(true);
            Get<Button>("Stop").Click+=(s,e)=>Stop(false);
            Get<Button>("ShowLog").Click+=(s,e)=>Get<RadioButton>("NavLog").IsChecked=true;
            copyResetTimer.Tick+=(s,e)=>{
                copyResetTimer.Stop();
                Get<Button>("CopyLog").Content="复制记录";
            };
            Get<Button>("CopyLog").Click+=(s,e)=>{
                string text=Get<TextBox>("Output").Text;
                if(String.IsNullOrEmpty(text)) return;
                try {
                    Clipboard.SetText(text);
                    Get<Button>("CopyLog").Content="已复制 ✓";
                    copyResetTimer.Stop();
                    copyResetTimer.Start();
                } catch(Exception ex) { Message("复制失败："+ex.Message); }
            };
            Get<Button>("ClearLog").Click+=(s,e)=>{
                string _;
                while(lines.TryDequeue(out _)) { }
                Get<TextBox>("Output").Clear();
                Get<TextBlock>("LogEmpty").Visibility=Visibility.Visible;
                copyResetTimer.Stop();
                Get<Button>("CopyLog").Content="复制记录";
                UpdateLogButtons();
            };
            Get<Button>("Report").Click+=(s,e)=>{
                if(busy || refreshing) return;
                try { var file=Path.Combine(root,"data","doctor_report.txt");
                    if(!File.Exists(file)) throw new IOException("请先运行项目自检。");
                    lines.Enqueue("—— 最近自检报告 ——");
                    foreach(var line in File.ReadLines(file,Encoding.UTF8)) lines.Enqueue(line);
                    Get<RadioButton>("NavLog").IsChecked=true;
                    Flush(true);
                } catch(Exception ex) { Message(ex.Message); }
            };
            var searchBoxInit=Get<TextBox>("Search");
            searchBoxInit.TextChanged+=(s,e)=>Filter();
            searchBoxInit.PreviewKeyDown+=(s,e)=>{
                if(e.Key==Key.Escape && !String.IsNullOrEmpty(searchBoxInit.Text)) {
                    searchBoxInit.Clear();
                    e.Handled=true;
                }
            };
            Get<Button>("ClearSearch").Click+=(s,e)=>{
                var box=Get<TextBox>("Search");
                box.Clear();
                box.Focus();
            };
            Get<CheckBox>("PendingOnly").Checked+=(s,e)=>SyncStatusFromCheckbox(true);
            Get<CheckBox>("PendingOnly").Unchecked+=(s,e)=>SyncStatusFromCheckbox(false);
            var statusFilter=Get<ComboBox>("StatusFilter");
            if(statusFilter!=null) statusFilter.SelectionChanged+=(s,e)=>SyncStatusFromCombo();
            var rowsGrid=Get<DataGrid>("Rows");
            ledgerView=new ListCollectionView(ledgerItems) { Filter=MatchesLedgerFilter };
            rowsGrid.ItemsSource=ledgerView;
            ledgerNoticeTimer.Tick+=(s,e)=>{
                ledgerNoticeTimer.Stop();
                var notice=Window.FindName("LedgerNotice") as TextBlock;
                if(notice!=null) notice.Visibility=Visibility.Collapsed;
            };
            rowsGrid.PreviewMouseRightButtonDown+=(s,e)=>{
                var hit=e.OriginalSource as DependencyObject;
                if(FindAncestor<System.Windows.Controls.Primitives.DataGridColumnHeader>(hit)!=null ||
                   FindAncestor<System.Windows.Controls.Primitives.ScrollBar>(hit)!=null) return;
                var clickedRow=FindAncestor<DataGridRow>(hit);
                if(clickedRow!=null) {
                    rowsGrid.SelectedItem=clickedRow.Item;
                } else {
                    rowsGrid.SelectedItem=null;
                }
            };
            rowsGrid.ContextMenuOpening+=(s,e)=>{
                var hit=e.OriginalSource as DependencyObject;
                if(FindAncestor<System.Windows.Controls.Primitives.DataGridColumnHeader>(hit)!=null ||
                   FindAncestor<System.Windows.Controls.Primitives.ScrollBar>(hit)!=null) {
                    e.Handled=true;
                }
            };
            Window.PreviewKeyDown+=async(s,e)=>{
                if(e.Key==Key.F5 && !busy && !refreshing && Keyboard.Modifiers==ModifierKeys.None) {
                    e.Handled=true;
                    await Refresh(true);
                } else if(Keyboard.Modifiers==ModifierKeys.Control && e.Key==Key.D1) {
                    e.Handled=true; Get<RadioButton>("NavHome").IsChecked=true;
                } else if(Keyboard.Modifiers==ModifierKeys.Control && e.Key==Key.D2) {
                    e.Handled=true; Get<RadioButton>("NavLedger").IsChecked=true;
                } else if(Keyboard.Modifiers==ModifierKeys.Control && e.Key==Key.D3) {
                    e.Handled=true; Get<RadioButton>("NavActions").IsChecked=true;
                } else if(Keyboard.Modifiers==ModifierKeys.Control && e.Key==Key.D4) {
                    e.Handled=true; Get<RadioButton>("NavLog").IsChecked=true;
                } else if(e.Key==Key.F && Keyboard.Modifiers==ModifierKeys.Control && Get<FrameworkElement>("Ledger").Visibility==Visibility.Visible) {
                    e.Handled=true;
                    var combo=Get<ComboBox>("StatusFilter");
                    if(combo!=null && combo.IsDropDownOpen) combo.IsDropDownOpen=false;
                    var searchBox=Get<TextBox>("Search");
                    searchBox.Focus();
                    searchBox.SelectAll();
                }
            };
            var rowMenu=rowsGrid.ContextMenu;
            Func<string,int,MenuItem> findMenuItem=(name,index)=>{
                var found=Window.FindName(name) as MenuItem;
                if(found!=null) return found;
                return rowMenu!=null && index<rowMenu.Items.Count ? rowMenu.Items[index] as MenuItem : null;
            };
            var copyNick=findMenuItem("CopyRowNick",0);
            var copyAccount=findMenuItem("CopyRowAccount",1);
            var copySummary=findMenuItem("CopyRowSummary",2);
            if(rowMenu!=null) {
                rowMenu.Opened+=(s,e)=>{
                    bool hasRow=rowsGrid.SelectedItem is LedgerRow;
                    if(copyNick!=null) copyNick.IsEnabled=hasRow;
                    if(copyAccount!=null) copyAccount.IsEnabled=hasRow;
                    if(copySummary!=null) copySummary.IsEnabled=hasRow;
                };
            }
            if(copyNick!=null) copyNick.Click+=(s,e)=>CopySelectedRow(r=>r.Name??"");
            if(copyAccount!=null) copyAccount.Click+=(s,e)=>CopySelectedRow(r=>r.Account??"");
            if(copySummary!=null) copySummary.Click+=(s,e)=>CopySelectedRow(r=>String.Format(CultureInfo.InvariantCulture,"#{0} {1} ({2}) 大号:{3} 小号:{4}{5}",r.Id,r.Name??"",r.Account??"",r.MainLabel,r.AltLabel,String.IsNullOrEmpty(r.Note)?"":" | "+r.Note));
            UpdateLogButtons();
            timer.Tick+=(s,e)=>Flush();
            Window.Loaded+=async(s,e)=>{timer.Start(); await Refresh(false);};
            Window.Closing+=(s,e)=>{ if(busy || galleryOpen) { e.Cancel=true; Stop(true,e); } };
            Window.Closed+=(s,e)=>{windowClosed=true; timer.Stop(); copyResetTimer.Stop(); ledgerNoticeTimer.Stop(); theme.Dispose(); reader.Dispose(); runner.Dispose(); galleryRunner.Dispose();};
        }
        static T FindAncestor<T>(DependencyObject current) where T : DependencyObject {
            while(current!=null) {
                var matched=current as T;
                if(matched!=null) return matched;
                current=(current is Visual || current is System.Windows.Media.Media3D.Visual3D)
                    ? VisualTreeHelper.GetParent(current)
                    : LogicalTreeHelper.GetParent(current);
            }
            return null;
        }
        void CopySelectedRow(Func<LedgerRow,string> selector) {
            var row=Get<DataGrid>("Rows").SelectedItem as LedgerRow;
            if(row==null) return;
            string value=selector(row);
            if(String.IsNullOrEmpty(value)) return;
            try {
                Clipboard.SetText(value);
                var notice=Window.FindName("LedgerNotice") as TextBlock;
                if(notice!=null) {
                    notice.Text="已复制 ✓";
                    notice.Visibility=Visibility.Visible;
                    ledgerNoticeTimer.Stop();
                    ledgerNoticeTimer.Start();
                }
            } catch(Exception ex) { Message("复制失败："+ex.Message); }
        }
        void SyncStatusFromCheckbox(bool pendingChecked) {
            if(syncingStatusFilter) return;
            syncingStatusFilter=true;
            try {
                statusFilterMode=pendingChecked?"pending":"all";
                var combo=Get<ComboBox>("StatusFilter");
                if(combo!=null) combo.SelectedIndex=pendingChecked?1:0;
            } finally { syncingStatusFilter=false; }
            Filter();
        }
        void SyncStatusFromCombo() {
            if(syncingStatusFilter) return;
            var combo=Get<ComboBox>("StatusFilter");
            var item=combo!=null ? combo.SelectedItem as ComboBoxItem : null;
            string mode=item!=null ? Convert.ToString(item.Tag,CultureInfo.InvariantCulture) : "all";
            if(String.IsNullOrEmpty(mode)) mode="all";
            syncingStatusFilter=true;
            try {
                statusFilterMode=mode;
                Get<CheckBox>("PendingOnly").IsChecked=(mode=="pending");
            } finally { syncingStatusFilter=false; }
            Filter();
        }
        bool MatchesLedgerFilter(object obj) {
            var r=obj as LedgerRow;
            if(r==null) return false;
            if(statusFilterMode=="pending" && !r.Pending) return false;
            if(statusFilterMode=="held" && !r.Held) return false;
            if(statusFilterMode=="done" && !r.Done) return false;
            if(String.IsNullOrEmpty(searchQuery)) return true;
            return r.Id.ToString(CultureInfo.InvariantCulture).IndexOf(searchQuery,StringComparison.OrdinalIgnoreCase)>=0 ||
                (r.Name??"").IndexOf(searchQuery,StringComparison.OrdinalIgnoreCase)>=0 ||
                (r.Account??"").IndexOf(searchQuery,StringComparison.OrdinalIgnoreCase)>=0 ||
                (r.MainLabel??"").IndexOf(searchQuery,StringComparison.OrdinalIgnoreCase)>=0 ||
                (r.AltLabel??"").IndexOf(searchQuery,StringComparison.OrdinalIgnoreCase)>=0 ||
                (r.Note??"").IndexOf(searchQuery,StringComparison.OrdinalIgnoreCase)>=0;
        }
        void LoadArtwork() {
            using(var stream=Assembly.GetExecutingAssembly().GetManifestResourceStream("FollowDesk.ReviewArt")) {
                var frame=BitmapDecoder.Create(stream,BitmapCreateOptions.PreservePixelFormat,BitmapCacheOption.OnLoad).Frames[0];
                int i=0;
                foreach(var name in new[]{"Review","Stale","Suspect"}) {
                    int left=i*frame.PixelWidth/3, right=(i+1)*frame.PixelWidth/3;
                    var crop=new CroppedBitmap(frame,new Int32Rect(left,0,right-left,frame.PixelHeight));
                    var brush=new ImageBrush(crop){Stretch=Stretch.UniformToFill};
                    brush.Freeze();
                    Get<Border>(name+"Art").Background=brush;
                    i++;
                }
            }
        }
        void ShowProgress(LedgerRow[] rows) {
            int completed=rows==null?0:rows.Count(r=>r.Done);
            int restricted=rows==null?0:rows.Count(r=>r.Held);
            int pending=rows==null?0:rows.Count(r=>r.Pending);
            Get<TextBlock>("CompletedCount").Text=rows==null?"—":completed.ToString("N0");
            Get<TextBlock>("RestrictedLabel").Text="受限保留 "+(rows==null?"—":restricted.ToString("N0"));
            Get<TextBlock>("PendingLabel").Text="待处理 "+(rows==null?"—":pending.ToString("N0"));
            double ratio=rows==null || rows.Length==0?0:(double)completed/rows.Length;
            Get<TextBlock>("ProgressText").Text=rows==null || rows.Length==0?"—":ratio.ToString("0.#%",CultureInfo.InvariantCulture);
            Get<System.Windows.Shapes.Path>("CompleteArc").Data=RingSegment(0,ratio);
            double retained=rows==null || rows.Length==0?0:(double)restricted/rows.Length;
            Get<System.Windows.Shapes.Path>("RestrictedArc").Data=RingSegment(ratio,retained);
        }
        static Geometry RingSegment(double start,double fraction) {
            const double radius=39, center=47;
            if(fraction<=0) return null;
            if(fraction>=0.9999) return new EllipseGeometry(new Point(center,center),radius,radius);
            Func<double,Point> point=t=>new Point(center+radius*Math.Sin(t*2*Math.PI),center-radius*Math.Cos(t*2*Math.PI));
            var geometry=new StreamGeometry();
            using(var ctx=geometry.Open()) {
                ctx.BeginFigure(point(start),false,false);
                ctx.ArcTo(point(start+fraction),new Size(radius,radius),0,fraction>.5,SweepDirection.Clockwise,true,false);
            }
            geometry.Freeze(); return geometry;
        }
        T Get<T>(string name) where T:FrameworkElement { return (T)Window.FindName(name); }
        void Page(string name) {
            foreach(var p in new[]{"Home","Ledger","Actions","Log"}) Get<FrameworkElement>(p).Visibility=p==name?Visibility.Visible:Visibility.Collapsed;
            Get<Button>("ShowLog").Visibility=name=="Log"?Visibility.Collapsed:Visibility.Visible;
            if(name=="Log") Flush();
        }
        void LocalButton(string name,Func<Task> action) {
            var button=Get<Button>(name); localButtons.Add(button);
            button.Click+=async(s,e)=>{ if(busy || refreshing) return; try{await action();}catch(Exception ex){Message(ex.Message);} };
        }
        void ExclusiveButton(string name,Func<Task> action) {
            var button=Get<Button>(name); exclusiveButtons.Add(button);
            button.Click+=async(s,e)=>{ if(busy || galleryOpen || refreshing) return; try{await action();}catch(Exception ex){Message(ex.Message);} };
        }
        bool Confirm(string title,string detail) {
            return MessageBox.Show(Window,detail,title,MessageBoxButton.YesNo,MessageBoxImage.Question,MessageBoxResult.No)==MessageBoxResult.Yes;
        }
        void Message(string message) { MessageBox.Show(Window,message,Window.Title,MessageBoxButton.OK,MessageBoxImage.Information); }
        void Status(string text) {
            lastStatusText=text;
            Get<TextBlock>("Status").Text=text;
            string brush=text.Contains("失败")?"Danger":
                text.Contains("提醒") || text.Contains("中止") || text.Contains("取消")?"Caution":
                (busy || galleryOpen) && !text.EndsWith("已完成")?"Accent":"SageInk";
            Get<System.Windows.Shapes.Ellipse>("StatusDot").Fill=(Brush)Window.FindResource(brush);
        }
        void UpdateLogButtons() {
            bool hasText=Get<TextBox>("Output").Text.Length>0;
            var copy=Get<Button>("CopyLog");
            var clear=Get<Button>("ClearLog");
            copy.IsEnabled=hasText;
            clear.IsEnabled=hasText;
            copy.ToolTip=hasText?"复制当前执行输出到剪贴板":"暂无任务记录可复制";
            clear.ToolTip=hasText?"清空当前窗口显示的任务记录":"暂无任务记录可清空";
        }
        void Controls() {
            bool canLocal=!busy && !refreshing;
            bool canExclusive=canLocal && !galleryOpen;
            string galleryLockTip="审阅画廊打开期间暂不可执行此操作，请先关闭浏览器";
            string busyTip="当前有任务正在运行，请稍候";
            foreach(var b in localButtons) b.IsEnabled=canLocal;
            foreach(var b in exclusiveButtons) b.IsEnabled=canExclusive;
            var compare=Get<Button>("Compare");
            compare.IsEnabled=canLocal && data!=null && data.canCompare;
            compare.ToolTip=!canLocal ? busyTip : data!=null && data.canCompare ? "对比并保存本轮变化清单" : "完成两次在线更新后可以对比变化";
            var rebuild=Get<Button>("Rebuild");
            rebuild.IsEnabled=canExclusive && data!=null && data.snapshot!=null;
            rebuild.ToolTip=galleryOpen ? galleryLockTip : !canLocal ? busyTip : data!=null && data.snapshot!=null ? "用已采集的本地数据重建画廊" : "先在线更新一次，生成关注快照";
            Get<Button>("Online").ToolTip=galleryOpen ? galleryLockTip : !canLocal ? busyTip : "使用大号在线采集关注快照、核验状态并更新三个画廊";
            bool hasRetryable=data!=null && data.ledger!=null && data.ledger.Any(r=>r.Retryable);
            var resetHeld=Get<Button>("ResetHeld");
            resetHeld.IsEnabled=canLocal && hasRetryable;
            resetHeld.ToolTip=!canLocal ? busyTip : hasRetryable ? "将身份待核对、复查失败或待人工复核的记录重新放回待处理队列" : "当前没有可重置的异常挂起记录";
            bool hasAlerts=data!=null && data.refollowAlerts>0;
            var accept=Get<Button>("AcceptRefollow");
            accept.Visibility=hasAlerts ? Visibility.Visible : Visibility.Collapsed;
            accept.Content=hasAlerts ? "确认重关并移出登记（"+data.refollowAlerts+"）…" : "确认重关并移出登记…";
            accept.IsEnabled=canExclusive && hasAlerts;
            accept.ToolTip=galleryOpen ? galleryLockTip : !canLocal ? busyTip : "确认当前重关账号并将其从取关登记表移出";
            var importKeep=Get<Button>("ImportKeep");
            importKeep.ToolTip=galleryOpen ? galleryLockTip : !canLocal ? busyTip : "将名单中标为「保留」的账号加入永久保留名单";
            Get<Button>("Dry").ToolTip=galleryOpen ? galleryLockTip : !canLocal ? busyTip : "打开大号浏览器只读核对名单中的当前关注状态";
            Get<Button>("Execute").ToolTip=galleryOpen ? galleryLockTip : !canLocal ? busyTip : "对核对通过的账号实际执行大号取关";
            Get<Button>("Transfer").ToolTip=galleryOpen ? galleryLockTip : !canLocal ? busyTip : "执行双账号增量迁移（先确认大号关注，再小号取关）";
            Get<Button>("BindMain").ToolTip=galleryOpen ? galleryLockTip : !canLocal ? busyTip : "打开大号浏览器登录、核实登录态或首次绑定大号";
            Get<Button>("BindAlt").ToolTip=galleryOpen ? galleryLockTip : !canLocal ? busyTip : "打开小号浏览器登录、核实登录态或首次绑定小号";
            Get<Button>("Registry").ToolTip=galleryOpen ? galleryLockTip : !canLocal ? busyTip : "拉取大号最新关注列表，更新取关登记表与重关提醒";
            Get<Button>("Preview").ToolTip=canLocal ? "离线解析名单并预览待处理条目" : busyTip;
            Get<Button>("Check").ToolTip=canLocal ? "检查环境、账号绑定、核心数据完整性与画廊产物" : busyTip;
            Get<Button>("ViewKeep").ToolTip=canLocal ? "在任务记录中列出全部永久保留账号" : busyTip;
            bool hasReport=File.Exists(Path.Combine(root,"data","doctor_report.txt"));
            var reportBtn=Get<Button>("Report");
            reportBtn.IsEnabled=canLocal && hasReport;
            reportBtn.ToolTip=!canLocal ? "任务运行期间暂不可插入历史自检报告" : hasReport ? "在任务记录中查看最近一次自检报告" : "请先运行项目自检";
            foreach(var name in galleryButtons.Keys) {
                int? count=null;
                if(data!=null && data.galleries!=null) data.galleries.TryGetValue(galleryButtons[name],out count);
                var btn=Get<Button>(name);
                btn.IsEnabled=canExclusive && count.HasValue;
                btn.ToolTip=!count.HasValue ? "请先在线更新或从快照重建画廊"
                    : galleryOpen ? "审阅画廊已打开，关闭浏览器后可再次打开"
                    : (busy || refreshing) ? busyTip
                    : "在审阅浏览器中打开此画廊";
            }
            Get<Button>("Stop").IsEnabled=!stopping && !galleryStopping && (busy || galleryOpen);
            Get<Button>("Stop").Visibility=(busy || galleryOpen)?Visibility.Visible:Visibility.Collapsed;
            Get<Button>("Refresh").IsEnabled=canLocal;
            Get<Button>("Refresh").ToolTip=canLocal ? "重新读取本地台账和快照" : busyTip;
            UpdateLogButtons();
        }
        void Stop(bool close, CancelEventArgs closingArgs = null) {
            bool stopTask=busy && !stopping;
            bool stopGallery=galleryOpen && !galleryStopping && (close || !busy);
            if(!stopTask && !stopGallery) {
                if(close) {
                    if(closingArgs!=null && !busy && !galleryOpen) { closingArgs.Cancel=false; return; }
                    closeRequested=true;
                }
                return;
            }
            string detail=stopTask && !stopGallery && galleryOpen
                ? "将结束本次本地任务，已打开的审阅画廊将保持运行。"
                : "将结束本次任务及其打开的浏览器。已发生的账号操作可能需要重新核对。";
            if(!Confirm(close?"中止任务并关闭管理台？":"中止当前任务？",detail)) return;
            stopTask=busy && !stopping;
            stopGallery=galleryOpen && !galleryStopping && (close || !busy);
            if(!stopTask && !stopGallery) {
                if(close) {
                    if(!busy && !galleryOpen) {
                        if(closingArgs!=null) { closingArgs.Cancel=false; return; }
                        if(!windowClosed) Window.Dispatcher.BeginInvoke(new Action(Window.Close));
                        return;
                    }
                    closeRequested=true;
                }
                Controls();
                return;
            }
            closeRequested=closeRequested || close;
            try {
                if(stopTask) { stopping=true; runner.Stop(); }
                if(stopGallery) { galleryStopping=true; galleryRunner.Stop(); }
                Status("正在中止任务…");
            } catch(Exception ex) {
                if(stopTask) stopping=false;
                if(stopGallery) galleryStopping=false;
                closeRequested=false;
                Message(ex.Message);
            }
            Controls();
        }
        Task ListAction(string action) {
            string raw=Get<TextBox>("ListFile").Text.Trim().Trim('"');
            if(raw=="") throw new IOException("请先选择决定名单或 CSV 清单。");
            string file;
            try {
                file=Path.IsPathRooted(raw)?raw:Path.Combine(root,raw);
                file=Path.GetFullPath(file);
            } catch(ArgumentException) {
                throw new IOException("名单路径格式无效，请重新选择文件。");
            } catch(NotSupportedException) {
                throw new IOException("名单路径格式无效，请重新选择文件。");
            } catch(PathTooLongException) {
                throw new IOException("名单路径格式无效，请重新选择文件。");
            }
            if(!File.Exists(file)) throw new IOException("请选择存在的决定名单或 CSV 清单。");
            if(action=="Keep") {
                if(!Confirm("确认导入永久保留名单？","名单："+file+"\n将把名单中标为「保留」的账号加入永久保留名单（user_keep_list.json），并自动移出重关提醒。")) return Task.FromResult(0);
                return Run("导入永久保留名单",true,"keep","import",file);
            }
            string limit=Get<TextBox>("Limit").Text.Trim(); int n;
            if(limit!="" && (!int.TryParse(limit,NumberStyles.None,CultureInfo.InvariantCulture,out n) || n<1))
                throw new ArgumentException("本次处理上限须为正整数，或留空处理全部候选。");
            var args=new List<string>{action=="Preview"?"preview":"unfollow",file};
            if(limit!="") args.AddRange(new[]{"--limit",limit});
            if(action=="Execute") {
                if(!Confirm("确认大号执行取关？","名单："+file+"\n数量上限："+(limit==""?"全部候选":limit)+"\n将对核对通过的账号实际执行取关。")) return Task.FromResult(0);
                args.Add("--execute");
            }
            return Run(action=="Preview"?"本地名单预览":action=="Dry"?"在线核对名单":"执行大号取关",action!="Preview",args.ToArray());
        }
        async Task WaitRefreshIfNeeded() {
            var wait=activeRefresh;
            if(refreshing && wait!=null) await wait;
        }
        async Task BindAccount(string role) {
            await WaitRefreshIfNeeded();
            if(busy || galleryOpen || refreshing || windowClosed) return;
            string label=role=="main"?"目标大号":"来源小号";
            string title="登录 / 绑定"+label;
            busy=true; stopping=false; Controls(); Status(title+" · 请在浏览器中登录");
            lines.Enqueue(Environment.NewLine+"["+DateTime.Now.ToString("HH:mm:ss")+"] "+title);
            Get<RadioButton>("NavLog").IsChecked=true;
            Flush(true);
            Action<string> output=line=>{ lines.Enqueue(line); };
            try {
                int loginCode=await runner.Run(new[]{"scripts/run.mjs","setup",role,"--login"},output,output);
                if(stopping || closeRequested) {
                    busy=false; stopping=false; Status(title+" · 已中止"); lines.Enqueue(title+" · 已中止"); return;
                }
                if(loginCode!=0) {
                    busy=false; stopping=false; Status(title+" · 失败（退出码 "+loginCode+"）"); lines.Enqueue(title+" · 失败（退出码 "+loginCode+"）"); return;
                }
                Status(title+" · 正在核验登录身份");
                var inspectLines=new ConcurrentQueue<string>();
                int inspectCode=await runner.Run(
                    new[]{"scripts/run.mjs","setup",role,"--inspect"},
                    line=>{ inspectLines.Enqueue(line); },
                    output);
                if(stopping || closeRequested) {
                    busy=false; stopping=false; Status(title+" · 已中止"); lines.Enqueue(title+" · 已中止"); return;
                }
                if(inspectCode!=0) {
                    foreach(var l in inspectLines) lines.Enqueue(l);
                    busy=false; stopping=false; Status(title+" · 失败（退出码 "+inspectCode+"）"); lines.Enqueue(title+" · 失败（退出码 "+inspectCode+"）"); return;
                }
                string jsonLine=inspectLines.ToArray().LastOrDefault(l=>l!=null && l.TrimStart().StartsWith("{",StringComparison.Ordinal));
                var info=jsonLine==null?null:new JavaScriptSerializer().Deserialize<AccountInspect>(jsonLine);
                if(info==null || String.IsNullOrEmpty(info.short_id)) {
                    busy=false; stopping=false; Status(title+" · 失败"); lines.Enqueue("未能读取到登录账号信息，请重试。"); return;
                }
                if(!info.alreadyBound) {
                    string detail="检测到当前登录账号：\n昵称："+(info.nickname??"")+"\n抖音号："+(info.douyin_id??"")+"\n内部编号："+info.short_id+"\n\n确认将此账号绑定为"+label+"？";
                    if(!Confirm("确认绑定"+label+"？",detail)) {
                        busy=false; stopping=false; lines.Enqueue("已取消绑定"+label+"。"); Status(title+" · 已取消"); return;
                    }
                    if(stopping || closeRequested) {
                        busy=false; stopping=false; Status(title+" · 已中止"); lines.Enqueue(title+" · 已中止"); return;
                    }
                }
                int confirmCode=await runner.Run(new[]{"scripts/run.mjs","setup",role,"--confirm",info.short_id},output,output);
                string result=stopping?"已中止":confirmCode!=0?"失败（退出码 "+confirmCode+"）":"已完成";
                busy=false; stopping=false;
                Status(title+" · "+result); lines.Enqueue(title+" · "+result);
            } catch(Exception ex) {
                busy=false; stopping=false;
                Status(title+" · 启动或执行失败"); lines.Enqueue(ex.Message);
            } finally {
                Flush(); busy=false; stopping=false; Controls();
            }
            if(closeRequested) { if(!galleryOpen && !windowClosed) GC.KeepAlive(Window.Dispatcher.BeginInvoke(new Action(Window.Close))); }
            else if(!windowClosed) await Refresh();
        }
        async Task RunGallery(string title,string role) {
            await WaitRefreshIfNeeded();
            if(busy || galleryOpen || refreshing || windowClosed) return;
            galleryOpen=true; galleryStopping=false; Controls(); Status(title+" · 正在运行");
            lines.Enqueue(Environment.NewLine+"["+DateTime.Now.ToString("HH:mm:ss")+"] "+title);
            int warn=0;
            Action<string> output=line=>{
                if(line.Contains("[WARN]")) Interlocked.Exchange(ref warn,1);
                lines.Enqueue(line);
            };
            try {
                int code=await galleryRunner.Run(new[]{"scripts/run.mjs","open",role},output,output);
                string result=galleryStopping?"已中止":code!=0?"失败（退出码 "+code+"）":warn!=0?"完成，有提醒":"已完成";
                galleryOpen=false; galleryStopping=false;
                if(!busy) Status(title+" · "+result);
                lines.Enqueue(title+" · "+result);
            } catch(Exception ex) {
                galleryOpen=false; galleryStopping=false;
                if(!busy) Status(title+" · 启动或执行失败");
                lines.Enqueue(ex.Message);
            } finally {
                Flush(); galleryOpen=false; galleryStopping=false; Controls();
            }
            if(closeRequested) { if(!busy && !windowClosed) GC.KeepAlive(Window.Dispatcher.BeginInvoke(new Action(Window.Close))); }
            else if(!windowClosed) await Refresh();
        }
        Task Run(string title,params string[] args) { return Run(title,false,args); }
        async Task Run(string title,bool exclusive,params string[] args) {
            await WaitRefreshIfNeeded();
            if(busy || refreshing || windowClosed || (exclusive && galleryOpen)) return;
            busy=true; stopping=false; Controls(); Status(title+" · 正在运行");
            lines.Enqueue(Environment.NewLine+"["+DateTime.Now.ToString("HH:mm:ss")+"] "+title);
            if(args.Length==0 || args[0]!="open") { Get<RadioButton>("NavLog").IsChecked=true; Flush(true); }
            int warn=0;
            Action<string> output=line=>{
                if(line.Contains("[WARN]")) Interlocked.Exchange(ref warn,1);
                lines.Enqueue(line);
            };
            try {
                int code=await runner.Run(new[]{"scripts/run.mjs"}.Concat(args).ToArray(),output,output);
                string result=stopping?"已中止":code!=0?"失败（退出码 "+code+"）":warn!=0?"完成，有提醒":"已完成";
                busy=false; stopping=false;
                Status(galleryOpen ? "打开审阅画廊 · 正在运行（"+title+"："+result+"）" : title+" · "+result);
                lines.Enqueue(title+" · "+result);
            } catch(Exception ex) {
                busy=false; stopping=false;
                Status(galleryOpen ? "打开审阅画廊 · 正在运行（"+title+"：启动或执行失败）" : title+" · 启动或执行失败");
                lines.Enqueue(ex.Message);
            } finally {
                Flush(); busy=false; stopping=false; Controls();
            }
            if(closeRequested) { if(!galleryOpen && !windowClosed) GC.KeepAlive(Window.Dispatcher.BeginInvoke(new Action(Window.Close))); }
            else if(!windowClosed) await Refresh();
        }
        void Flush(bool forceScroll = false) {
            if(lines.IsEmpty) return;
            var chunk=new StringBuilder(); string line;
            while(chunk.Length<100000 && lines.TryDequeue(out line)) chunk.AppendLine(line);
            var box=Get<TextBox>("Output");
            string current=box.Text;
            if(current.Length>320000) {
                int start=current.Length-220000;
                int nl=current.IndexOf('\n',start);
                if(nl>=0 && nl+1<current.Length) start=nl+1;
                else if(start<current.Length && char.IsLowSurrogate(current[start])) start++;
                box.Text=current.Substring(start);
            }
            bool stickToBottom=forceScroll || box.ExtentHeight<=box.ViewportHeight || (box.VerticalOffset+box.ViewportHeight>=box.ExtentHeight-24);
            box.AppendText(chunk.ToString());
            if(stickToBottom) {
                box.ScrollToEnd();
                if(forceScroll) {
                    Window.Dispatcher.BeginInvoke(new Action(()=>{ if(!windowClosed) box.ScrollToEnd(); }), DispatcherPriority.Loaded);
                }
            }
            Get<TextBlock>("LogEmpty").Visibility=Visibility.Collapsed;
            UpdateLogButtons();
        }
        async Task Refresh(bool manual = false) {
            if(busy || windowClosed) return;
            if(activeRefresh!=null) { refreshPending=true; await activeRefresh; return; }
            activeRefresh=RefreshLoop(manual);
            try { await activeRefresh; } finally { activeRefresh=null; }
        }
        async Task RefreshLoop(bool manual) {
            if(busy || windowClosed) return;
            bool userTriggered=manual;
            do {
                refreshPending=false;
                refreshing=true; Controls();
                try {
                    var jsonLines=new ConcurrentQueue<string>(); var errorLines=new ConcurrentQueue<string>();
                    int code=await reader.Run(new[]{"desktop/status.mjs"},s=>jsonLines.Enqueue(s),s=>errorLines.Enqueue(s));
                    string errText=String.Join(Environment.NewLine,errorLines.ToArray()).Trim();
                    if(code!=0) throw new IOException(errText);
                    string jsonText=String.Join(Environment.NewLine,jsonLines.ToArray());
                    data=new JavaScriptSerializer {MaxJsonLength=16000000}.Deserialize<Overview>(jsonText);
                    if(data==null) throw new IOException("本地数据没有返回结果。");
                    ShowData();
                    if(!busy && (userTriggered || lastStatusText.StartsWith("刷新本地数据",StringComparison.Ordinal))) {
                        Status(galleryOpen ? "打开审阅画廊 · 正在运行" : "就绪");
                    }
                } catch(Exception ex) {
                    data=null; ShowData();
                    var warn=Get<TextBlock>("Warnings");
                    warn.Text="本地数据读取失败："+ex.Message;
                    warn.Visibility=Visibility.Visible;
                    var warnBox=Get<Border>("WarningsBox");
                    if(warnBox!=null) warnBox.Visibility=Visibility.Visible;
                    lines.Enqueue("[WARN] 本地数据读取失败："+ex.Message);
                    Flush();
                    Status("刷新本地数据 · 失败");
                } finally {refreshing=false; Controls();}
                userTriggered=false;
            } while(refreshPending && !busy && !closeRequested && !windowClosed);
        }
        void ShowData() {
            ShowProgress(data==null?null:data.ledger);
            string mainOwnerText=data==null || data.mainOwner==null?"尚未绑定":data.mainOwner;
            string altOwnerText=data==null || data.altOwner==null?"尚未绑定":data.altOwner;
            ((System.Windows.Documents.Run)Window.FindName("MainOwner")).Text=mainOwnerText;
            ((System.Windows.Documents.Run)Window.FindName("AltOwner")).Text=altOwnerText;
            var mainLine=Get<TextBlock>("MainOwnerLine");
            if(mainLine!=null) mainLine.ToolTip="目标 · 大号："+mainOwnerText;
            var altLine=Get<TextBlock>("AltOwnerLine");
            if(altLine!=null) altLine.ToolTip="来源 · 小号："+altOwnerText;
            var snap=data==null?null:data.snapshot;
            Get<TextBlock>("Following").Text=snap==null?"—":snap.count.ToString("N0");
            Get<TextBlock>("LedgerCount").Text=data==null || data.ledger==null?"—":data.ledger.Length.ToString("N0");
            Get<TextBlock>("RegistryCount").Text=data==null || !data.registry.HasValue?"—":data.registry.Value.ToString("N0");
            ((System.Windows.Documents.Run)Window.FindName("KeepCount")).Text=data==null || !data.keepCount.HasValue?"—":data.keepCount.Value.ToString("N0");
            Get<TextBlock>("Snapshot").Text="关注快照尚不可用";
            var notices=new List<string>();
            DateTimeOffset when;
            if(snap!=null && DateTimeOffset.TryParse(snap.date,CultureInfo.InvariantCulture,DateTimeStyles.RoundtripKind,out when)) {
                Get<TextBlock>("Snapshot").Text="大号关注快照　"+when.ToLocalTime().ToString("yyyy-MM-dd HH:mm");
                if(DateTimeOffset.Now-when>TimeSpan.FromHours(72)) notices.Add("关注快照超过 72 小时，画廊展示采集时的状态。");
            }
            if(data!=null && data.warnings!=null) notices.AddRange(data.warnings);
            var warnEl=Get<TextBlock>("Warnings");
            warnEl.Text=String.Join("\n",notices);
            Visibility warnVis=notices.Count>0?Visibility.Visible:Visibility.Collapsed;
            warnEl.Visibility=warnVis;
            var warnBox=Get<Border>("WarningsBox");
            if(warnBox!=null) warnBox.Visibility=warnVis;
            Get<TextBlock>("CheckResult").Text=(data==null?"—":data.report??"—");
            foreach(var item in galleryButtons) {
                int? count=null;
                if(data!=null && data.galleries!=null) data.galleries.TryGetValue(item.Value,out count);
                Get<TextBlock>(item.Key+"Count").Text=count.HasValue?count.Value+" 个账号":"需重建";
            }
            var grid=Get<DataGrid>("Rows");
            var prevSelected=grid.SelectedItem as LedgerRow;
            int? prevId=prevSelected!=null ? (int?)prevSelected.Id : null;
            var all=data==null || data.ledger==null?new LedgerRow[0]:data.ledger;
            string rawSearch=Get<TextBox>("Search").Text;
            searchQuery=rawSearch.Trim();
            Get<TextBlock>("SearchHint").Visibility=String.IsNullOrEmpty(rawSearch)?Visibility.Visible:Visibility.Collapsed;
            Get<Button>("ClearSearch").Visibility=String.IsNullOrEmpty(rawSearch)?Visibility.Collapsed:Visibility.Visible;
            ledgerItems.ResetWith(all);
            UpdateLedgerSummary();
            if(prevId.HasValue) {
                var match=ledgerItems.FirstOrDefault(r=>r.Id==prevId.Value);
                if(match!=null && ledgerView.Contains(match)) grid.SelectedItem=match;
            }
        }
        void Filter() {
            string rawSearch=Get<TextBox>("Search").Text;
            searchQuery=rawSearch.Trim();
            Get<TextBlock>("SearchHint").Visibility=String.IsNullOrEmpty(rawSearch)?Visibility.Visible:Visibility.Collapsed;
            Get<Button>("ClearSearch").Visibility=String.IsNullOrEmpty(rawSearch)?Visibility.Collapsed:Visibility.Visible;
            ledgerView.Refresh();
            UpdateLedgerSummary();
        }
        void UpdateLedgerSummary() {
            int matched=ledgerView.Count;
            int total=ledgerItems.Count;
            Get<TextBlock>("MatchCount").Text=matched+" / "+total;
            var empty=Get<TextBlock>("LedgerEmpty");
            if(matched==0) {
                empty.Text=total==0 ? "暂无迁移台账记录。" : "没有匹配的台账记录，可调整搜索词或状态筛选。";
                empty.Visibility=Visibility.Visible;
            } else {
                empty.Visibility=Visibility.Collapsed;
            }
        }
    }
    internal static class Program {
        [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr hwnd);
        [DllImport("user32.dll")] static extern bool IsIconic(IntPtr hwnd);
        [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr hwnd,int state);
        [STAThread] public static void Main() {
            try {
                string root=AppDomain.CurrentDomain.BaseDirectory;
                string id;
                using(var sha=SHA256.Create()) id=BitConverter.ToString(sha.ComputeHash(Encoding.UTF8.GetBytes(root.ToUpperInvariant()))).Replace("-","");
                bool first;
                using(var single=new Mutex(true,@"Local\DouyinFollowDesk-"+id,out first)) {
                    if(!first) {
                        using(var self=Process.GetCurrentProcess()) {
                            string selfFile=self.MainModule.FileName;
                            foreach(var other in Process.GetProcessesByName(self.ProcessName)) {
                                using(other) {
                                    try {
                                        if(other.Id==self.Id || other.MainWindowHandle==IntPtr.Zero) continue;
                                        if(!String.Equals(other.MainModule.FileName,selfFile,StringComparison.OrdinalIgnoreCase)) continue;
                                        if(IsIconic(other.MainWindowHandle)) ShowWindow(other.MainWindowHandle,9);
                                        SetForegroundWindow(other.MainWindowHandle); break;
                                    } catch(Win32Exception) {
                                        continue;
                                    } catch(InvalidOperationException) {
                                        continue;
                                    }
                                }
                            }
                        } return;
                    }
                    var app=new Application();
                    app.Run(new Desk(root).Window);
                }
            } catch(Exception ex) {MessageBox.Show(ex.Message,"关序启动失败",MessageBoxButton.OK,MessageBoxImage.Error);}
        }
    }
}
