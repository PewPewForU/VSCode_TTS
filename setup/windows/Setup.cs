using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.IO;
using System.IO.Compression;
using System.Net;
using System.Reflection;
using System.Security.Cryptography;
using System.Threading;
using System.Threading.Tasks;
using System.Web.Script.Serialization;
using System.Windows.Forms;

[assembly: AssemblyTitle("Local Markdown Reader Setup")]
[assembly: AssemblyVersion("0.1.5.0")]

sealed class Setup {
    const string PythonFolder = "cpython-3.12.16-windows-x86_64-none";
    const string Archive = "cpython-3.12.16+20261201-x86_64-pc-windows-msvc-install_only_stripped.tar.gz";
    readonly string profile, local, folder, run;
    readonly Action<int,string> show;
    readonly Dictionary<string,object> pins;
    static string Join(params string[] parts) { return Path.Combine(parts); }
    static void Require(bool ok, string message) { if (!ok) throw new InvalidOperationException(message); }

    public Setup(string user, Action<int,string> progress) {
        profile = user;
        local = Join(profile,"AppData","Local");
        folder = Join(local,"LocalMarkdownReader.Setup");
        run = Join(folder,"run-"+Guid.NewGuid().ToString("N").Substring(0,12));
        show = progress;
        var assembly = Assembly.GetExecutingAssembly();
        using (var reader = new StreamReader(assembly.GetManifestResourceStream("pins.json")))
            pins = new JavaScriptSerializer().Deserialize<Dictionary<string,object>>(reader.ReadToEnd());
    }
    static void CheckPath(string path) {
        for (string p = path; p != null; p = Path.GetDirectoryName(p))
            if (Directory.Exists(p) || File.Exists(p))
                Require((File.GetAttributes(p) & FileAttributes.ReparsePoint)==0, "Setup needs standard Windows folders without redirects.");
    }
    static bool Matches(string file, string hash) {
        CheckPath(file);
        if (!File.Exists(file)) return false;
        using (var stream = File.OpenRead(file))
        using (var sha = SHA256.Create())
            return BitConverter.ToString(sha.ComputeHash(stream)).Replace("-","").ToLowerInvariant()==hash;
    }
    void Download(string url, string file, string key) {
        string expected = (string)pins[key];
        if (Matches(file,expected)) return;
        Directory.CreateDirectory(Path.GetDirectoryName(file));
        var part = Join(run,key+".part");
        using (var client = new WebClient()) {
            client.Headers[HttpRequestHeader.UserAgent] = "LocalMarkdownReader-Setup/0.1.5";
            client.DownloadFile(url,part);
        }
        Require(Matches(part,expected),"Download failed verification. Stop and check the release checksums.");
        if (File.Exists(file)) File.Replace(part,file,null);
        else File.Move(part,file);
    }
    void Execute(string exe, string args, string failure, bool progress) {
        var start = new ProcessStartInfo(exe,args) {
            WorkingDirectory=run, CreateNoWindow=true, UseShellExecute=false,
            RedirectStandardOutput=true, RedirectStandardError=true
        };
        var env = start.EnvironmentVariables;
        env.Clear();
        foreach (string key in new[]{"SystemRoot","WINDIR","SystemDrive","ProgramFiles","NUMBER_OF_PROCESSORS","PROCESSOR_ARCHITECTURE"})
            env[key]=Environment.GetEnvironmentVariable(key);
        env["PATH"]=Environment.SystemDirectory;
        env["USERPROFILE"]=profile;
        env["LOCALAPPDATA"]=local;
        env["APPDATA"]=Join(profile,"AppData","Roaming");
        env["TMP"]=env["TEMP"]=Join(run,"temp");
        env["UV_CACHE_DIR"]=Join(run,"cache");
        string error = failure;
        bool passed = !progress;
        using (var child = Process.Start(start)) {
            child.ErrorDataReceived += delegate { };
            child.BeginErrorReadLine();
            string line;
            while ((line=child.StandardOutput.ReadLine())!=null) {
                int pos=line.IndexOf('|'), percent;
                if (!progress || pos<1 || !int.TryParse(line.Substring(0,pos),out percent)) continue;
                if (percent==-1) error=line.Substring(pos+1);
                if (percent==100) passed=true;
                if (percent>=0 && percent<=100) show(percent,line.Substring(pos+1));
            }
            child.WaitForExit();
            Require(child.ExitCode==0 && passed,error);
        }
    }
    public void Install(bool extension) {
        Require(Environment.Is64BitOperatingSystem && Environment.GetEnvironmentVariable("PROCESSOR_ARCHITECTURE")=="AMD64",
            "This preview requires Windows x64.");
        CheckPath(run);
        string runtime=Join(local,"LocalMarkdownReaderRuntime");
        string home=Join(runtime,PythonFolder);
        string engine=Join(local,"LocalMarkdownReader");
        CheckPath(home);
        CheckPath(engine);
        if (Directory.Exists(engine) && !Directory.Exists(home))
            throw new InvalidOperationException("Existing engine preserved. Run Local Reader: Check Local Engine in VS Code. If setup was interrupted, see the recovery steps on GitHub.");
        if (!Directory.Exists(engine))
            Require(new DriveInfo(Path.GetPathRoot(local)).AvailableFreeSpace>=12L*1024*1024*1024,
                "Free at least 12 GB on your Windows profile drive and try again.");
        Directory.CreateDirectory(Join(run,"temp"));
        var assembly=Assembly.GetExecutingAssembly();
        foreach (string name in assembly.GetManifestResourceNames())
            using (var resource=assembly.GetManifestResourceStream(name))
            using (var output=File.Open(Join(run,name),FileMode.CreateNew,FileAccess.Write))
                resource.CopyTo(output);
        ServicePointManager.SecurityProtocol=SecurityProtocolType.Tls12;
        string python=Join(home,"python.exe");
        if (!Directory.Exists(engine) || !Directory.Exists(home)) {
            show(2,"Downloading and verifying uv 0.13.14");
            string zip=Join(folder,"uv.zip"), uv=Join(run,"uv.exe");
            Download("https://github.com/astral-sh/uv/releases/download/0.13.14/uv-x86_64-pc-windows-msvc.zip",zip,"uvZip");
            using (var bundle=ZipFile.OpenRead(zip)) bundle.GetEntry("uv.exe").ExtractToFile(uv);
            Require(Matches(uv,(string)pins["uvExe"]),"uv failed its integrity check.");
            if (!Directory.Exists(home)) {
                show(6,"Downloading and verifying Python 3.12.16 for Windows");
                string mirror=Join(folder,"mirror");
                Download("https://github.com/astral-sh/python-build-standalone/releases/download/20261201/"+Uri.EscapeDataString(Archive),
                    Join(mirror,"20261201",Archive),"pythonArchive");
                show(10,"Preparing a private copy of Python");
                Execute(uv,"python install 3.12.16 --no-config --no-bin --no-registry --mirror \""+
                    new Uri(mirror).AbsoluteUri+"\" --install-dir \""+runtime+"\"",
                    "Python installation failed. Check available space and access to the profile folder.",false);
            }
        }
        foreach (var pin in (Dictionary<string,object>)pins["python"])
            Require(Matches(Join(home,pin.Key),(string)pin.Value),"Private Python failed verification. See the recovery steps on GitHub.");
        Execute(python,"-I -B -u -X utf8 install.py"+(extension?" --extension":""),
            "Setup did not finish. Check Windows compatibility, available space and folder permissions.",true);
    }
#if HELPER
    // The Marketplace package contains no nested VSIX and cannot install an extension.
    // Only numeric progress crosses into the extension host.
    static int Main(string[] args) {
        int last=0;
        try {
            string user=Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
#if TEST
            if (args.Length!=2 || args[0]!="--install-engine") return 2;
            string test=Path.GetFullPath(args[1]);
            if (!File.Exists(Join(test,"isolated-test.marker")) || test.Equals(user,StringComparison.OrdinalIgnoreCase)) return 2;
            user=test;
#else
            if (args.Length!=1 || args[0]!="--install-engine") return 2;
            if (String.IsNullOrEmpty(user) ||
                !Join(user,"AppData","Local").Equals(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),StringComparison.OrdinalIgnoreCase) ||
                !user.Equals(Environment.GetEnvironmentVariable("USERPROFILE"),StringComparison.OrdinalIgnoreCase)) return 3;
#endif
            bool first;
            using (var guard=new Mutex(true,@"Local\LocalMarkdownReaderSetup",out first)) {
                if (!first) return 4;
                if (Directory.Exists(Join(user,"AppData","Local","LocalMarkdownReader"))) return 5;
                new Setup(user,delegate(int n,string message) {
                    if (n>last) {
                        last=n;
                        try { Console.WriteLine(n); } catch (IOException) { /* VS Code closed */ }
                    }
                }).Install(false);
                return last==100 ? 0 : 1;
            }
        } catch (WebException) { return 6; }
        catch (InvalidOperationException ex) {
            if (ex.Message.StartsWith("Free at least ")) return 7;
            if (ex.Message.StartsWith("Download interrupted")) return 6;
            if (ex.Message.Contains("0xC0000005")) return 12;
            if (ex.Message.Contains("verification") || ex.Message.Contains("integrity")) return 8;
            return last==94 ? 9 : 1;
        } catch (Exception) { return 1; }
    }
#elif TEST
    static int Main(string[] args) {
        string user=Path.GetFullPath(args[0]);
        if (!File.Exists(Join(user,"isolated-test.marker")) || user.Equals(Environment.GetFolderPath(Environment.SpecialFolder.UserProfile),StringComparison.OrdinalIgnoreCase)) return 2;
        new Setup(user,(n,s)=>Console.WriteLine(n+" "+s)).Install(false);
        return 0;
    }
#else
    [STAThread]
    static void Main() {
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        bool first;
        using (var guard=new Mutex(true,@"Local\LocalMarkdownReaderSetup",out first)) {
            if (!first) { MessageBox.Show("Setup is already running."); return; }
            Application.Run(new Window());
        }
    }
    sealed class Window : Form {
        readonly CheckBox extension = new CheckBox { Text="Also install the included VS Code extension (0.1.5 VSIX)", Checked=true };
        readonly Label status = new Label { Text="Ready to set up this Windows account." };
        readonly ProgressBar bar = new ProgressBar();
        readonly Button install = new Button { Text="Install" };
        bool busy, done;
        public Window() {
            Text="Local Markdown Reader  0.1.5";
            Font=new Font("Segoe UI",10);
            AutoScaleMode=AutoScaleMode.Dpi;
            ClientSize=new Size(554,360);
            FormBorderStyle=FormBorderStyle.FixedDialog;
            MaximizeBox=false;
            StartPosition=FormStartPosition.CenterScreen;
            BackColor=Color.White;
            var title=new Label { Text="Set up Local Markdown Reader", Font=new Font("Segoe UI",17,FontStyle.Bold) };
            var about=new Label { Text="Get Kokoro, four English voices and a private Python runtime for offline reading. Requires desktop VS Code 1.150 or later on Windows x64.\r\n\r\nAbout 2.4 GB to download. Allow 12 GB of free space during setup." };
            title.SetBounds(24,18,510,42);
            about.SetBounds(26,65,502,91);
            extension.SetBounds(26,157,504,30);
            if (Assembly.GetExecutingAssembly().GetManifestResourceInfo("reader.vsix")==null)
                extension.Visible=extension.Checked=false;
            bar.SetBounds(26,201,502,12);
            status.SetBounds(26,228,502,70);
            install.SetBounds(405,304,123,37);
            Controls.AddRange(new Control[]{title,about,extension,bar,status,install});
            install.Click+=Start;
            FormClosing+=(sender,e)=>{ e.Cancel=busy; };
        }
        void UpdateProgress(int n,string s) {
            BeginInvoke(new Action(delegate { bar.Value=n; status.Text=s; }));
        }
        async void Start(object sender,EventArgs e) {
            if (done) { Close(); return; }
            busy=true;
            extension.Enabled=install.Enabled=false;
            bool include=extension.Checked;
            try {
                var profile=Environment.GetFolderPath(Environment.SpecialFolder.UserProfile);
                Require(Join(profile,"AppData","Local").Equals(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),StringComparison.OrdinalIgnoreCase),
                    "Setup needs a standard Windows profile with local AppData.");
                await Task.Run(()=>new Setup(profile,UpdateProgress).Install(include));
                done=true;
            } catch (WebException) { status.Text="Download interrupted. Check your network and retry. Verified files are reused."; }
            catch (InvalidOperationException ex) { status.Text=ex.Message; }
            catch (Exception) { status.Text="Setup could not finish. Check disk space and folder permissions. See the Windows setup guide on GitHub."; }
            busy=false;
            install.Text=done?"Finish":"Retry";
            install.Enabled=true;
            extension.Enabled=!done;
        }
    }
#endif
}
