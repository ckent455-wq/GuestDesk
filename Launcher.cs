using System;
using System.IO;
using System.IO.Compression;
using System.Diagnostics;
using System.Net;
using System.Text.RegularExpressions;
using System.Threading;
using System.Reflection;
using System.Security.Cryptography;
using System.Windows.Forms;
using System.Web.Script.Serialization;

class GuestDesk {
    static string home = Environment.GetEnvironmentVariable("GUESTDESK_DATA") ??
        Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData),"GuestDeskPilot");
    static string app = Path.Combine(home,"app");
    static string pointer = Path.Combine(app,"current.txt");
    static string log = Path.Combine(home,"startup.log");
    static string url = "http://127.0.0.1:"+(Environment.GetEnvironmentVariable("GUESTDESK_PORT")??"4317")+"/";
    static bool test = Environment.GetEnvironmentVariable("GUESTDESK_TEST")=="1";
    static string self = Path.GetDirectoryName(Assembly.GetExecutingAssembly().Location);
    static string expected = "BUILD_VERSION";
    static string notice;
    static void Log(string s){
        Console.WriteLine(s);
        try {File.AppendAllText(log,DateTime.Now.ToString("s")+" "+s+Environment.NewLine);}catch{}
    }
    static void Alert(string text){
        Log(text);
        if(!test)MessageBox.Show(text+"\n\nStartup log: "+log,"GuestDesk",MessageBoxButtons.OK,MessageBoxIcon.Information);
    }
    static string VersionOf(string dir){
        var meta = File.ReadAllText(Path.Combine(dir,"GuestDesk","package.json"));
        return (string)new JavaScriptSerializer().Deserialize<System.Collections.Generic.Dictionary<string,object>>(meta)["version"];
    }
    static void CheckFiles(string dir,string version){
        foreach(string file in new[]{"runtime/node.exe","GuestDesk/server.cjs","GuestDesk/index.html","GuestDesk/live.js","GuestDesk/updater.cjs","GuestDesk/update-public.pem","GuestDesk/desk.js","GuestDesk/calendar.js","GuestDesk.exe"})
            if(!File.Exists(Path.Combine(dir,file)))throw new IOException("Missing "+file+". Download GuestDesk Setup again.");
        if(VersionOf(dir)!=version)throw new IOException("The application version does not match the release.");
    }
    static string Extract(Stream stream,string version){
        string dir=Path.Combine(app,"v"+version+"-"+Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(dir);
        using(var zip = new ZipArchive(stream,ZipArchiveMode.Read)){
            long size=0;
            foreach(var entry in zip.Entries){
                var dest=Path.GetFullPath(Path.Combine(dir,entry.FullName));
                if(!dest.StartsWith(dir+Path.DirectorySeparatorChar,StringComparison.OrdinalIgnoreCase)||entry.FullName.Contains(":")||(size+=entry.Length)>400000000)
                    throw new IOException("Invalid release archive.");
                Directory.CreateDirectory(Path.GetDirectoryName(dest));
                if(entry.Name.Length>0)entry.ExtractToFile(dest);
            }
        }
        CheckFiles(dir,version);
        return dir;
    }
    static string InitialFolder(){
        if(File.Exists(pointer)){
            var name=File.ReadAllText(pointer).Trim();
            if(Regex.IsMatch(name,@"^v\d+\.\d+\.\d+-[0-9a-f]{32}$")){
                var path=Path.Combine(app,name);
                try{
                    var v=VersionOf(path);CheckFiles(path,v);
                    if(new Version(v)>=new Version(expected))return path;
                }catch(Exception e){Log(e.Message);}
            }
        }
        using(var data=Assembly.GetExecutingAssembly().GetManifestResourceStream("GuestDesk.zip")){
            if(data!=null){
                Log("Installing GuestDesk "+expected+" for this Windows account...");
                return Extract(data,expected);
            }
        }
        CheckFiles(self,expected);return self;
    }
    static void Remember(string dir){
        if(Path.GetDirectoryName(dir)!=app)return;
        var temp=pointer+".new";
        File.WriteAllText(temp,Path.GetFileName(dir));
        if(File.Exists(pointer))File.Replace(temp,pointer,null);else File.Move(temp,pointer);
        if(test)return;
        try{
            string desktop=Environment.GetFolderPath(Environment.SpecialFolder.DesktopDirectory);
            dynamic shell=Activator.CreateInstance(Type.GetTypeFromProgID("WScript.Shell"));
            dynamic shortcut=shell.CreateShortcut(Path.Combine(desktop,"GuestDesk Pilot.lnk"));
            shortcut.TargetPath=Path.Combine(dir,"GuestDesk.exe");shortcut.WorkingDirectory=dir;
            shortcut.Description="Open GuestDesk";shortcut.Save();
        }catch(Exception e){Log("Desktop shortcut unavailable. Reopen the downloaded app. "+e.Message);}
    }
    static string Get(string route){
        try{
            var req=(HttpWebRequest)WebRequest.Create(url+route);
            req.Proxy=null;req.Timeout=800;req.ReadWriteTimeout=800;req.AllowAutoRedirect=false;
            using(var response=req.GetResponse())
            using(var reader=new StreamReader(response.GetResponseStream()))return reader.ReadToEnd();
        }catch{return "";}
    }
    // Only the Windows launcher reads the setup file. Sign a short-lived,
    // single-use invitation instead of putting the setup code in a URL.
    static string LaunchUrl(){
        string file=Path.Combine(home,"staff-setup.txt");
        if(!File.Exists(file))return url;
        try{
            string code=File.ReadAllText(file).Trim();
            if(!Regex.IsMatch(code,@"^(?:[a-f0-9]{4}-){4}[a-f0-9]{4}$"))return url;
            long seconds=(DateTime.UtcNow.Ticks-621355968000000000L)/TimeSpan.TicksPerSecond;
            string claim=seconds.ToString(System.Globalization.CultureInfo.InvariantCulture)+"."+Guid.NewGuid().ToString("N");
            var ascii=System.Text.Encoding.ASCII;
            using(var mac=new HMACSHA256(ascii.GetBytes(code))){
                byte[] digest=mac.ComputeHash(ascii.GetBytes("GuestDesk setup "+url+claim));
                return url+"#setup="+claim+"."+BitConverter.ToString(digest).Replace("-","").ToLowerInvariant();
            }
        }catch(IOException){return url;}catch(UnauthorizedAccessException){return url;}
    }
    static void Open(){
        Log("Open "+url+" in your browser. Leave this window open while using GuestDesk.");
        if(!test)try{Process.Start(new ProcessStartInfo(LaunchUrl()){UseShellExecute=true});}catch{Log("Please open the address above manually.");}
    }
    static void Run(){
        Directory.CreateDirectory(app);
        Log("Starting GuestDesk...");
        if(Get("api/health").Contains("\"app\":\"GuestDesk\"")){
            Log("GuestDesk is already running.");Open();return;
        }
        if(Get("api/desk").Contains("\"version\""))throw new Exception("A previous version of GuestDesk is still running. Close its server window, then open this app again.");
        string dir=InitialFolder(),fallback=null;
        bool recovered=false;
        bool first=true;
        while(true){
            string version=VersionOf(dir);
            string stage=Path.Combine(app,Guid.NewGuid().ToString("N")+".zip");
            notice=null;
            var start=new ProcessStartInfo(Path.Combine(dir,"runtime","node.exe"),"--no-warnings --use-system-ca GuestDesk/server.cjs");
            start.WorkingDirectory=dir;start.UseShellExecute=false;start.RedirectStandardOutput=true;start.RedirectStandardError=true;
            start.EnvironmentVariables["GUESTDESK_STAGE"]=stage;
            if(recovered)start.EnvironmentVariables["GUESTDESK_ROLLBACK"]="1";
            using(var child=new Process()){
                child.StartInfo=start;
                child.OutputDataReceived+=(o,e)=>{if(e.Data!=null){if(e.Data.StartsWith("GUESTDESK_UPGRADE "))notice=e.Data;else Log(e.Data);}};
                child.ErrorDataReceived+=(o,e)=>{if(e.Data!=null)Log(e.Data);};
                try{
                    child.Start();child.BeginOutputReadLine();child.BeginErrorReadLine();
                    var deadline=DateTime.UtcNow.AddSeconds(20);
                    bool ok=false;
                    while(!child.HasExited&&DateTime.UtcNow<deadline){
                        if(Get("api/health").Contains("\"version\":\""+version+"\"") && Get("").Contains("GuestDesk")){ok=true;break;}
                        Thread.Sleep(200);
                    }
                    if(!ok)throw new Exception("The GuestDesk server could not start. Check for another app using the same port or missing runtime files.");
                    Remember(dir);
                }catch(Exception e){
                    try{if(!child.HasExited){child.Kill();child.WaitForExit();}}catch{}
                    if(fallback==null)throw;
                    Log("Update failed. Returning to previous version. "+e.Message);
                    dir=fallback;fallback=null;recovered=true;continue;
                }
                fallback=null;
                Log("GuestDesk "+version+" ready.");
                if(first){Open();first=false;}
                child.WaitForExit();
                if(child.ExitCode==0)return;
                if(child.ExitCode!=42||notice==null)throw new Exception("GuestDesk stopped unexpectedly. Restart the app and check the startup log.");
            }
            try{
                var parts=notice.Split(' ');
                if(parts.Length!=3||!Regex.IsMatch(parts[1],@"^\d+\.\d+\.\d+$")||new Version(parts[1])<=new Version(version))throw new IOException("Invalid update.");
                using(var file=File.OpenRead(stage)){
                    using(var sha=SHA256.Create()){
                        if(BitConverter.ToString(sha.ComputeHash(file)).Replace("-","").ToLowerInvariant()!=parts[2])throw new IOException("Update changed after verification.");
                    }
                    file.Position=0;
                    var next=Extract(file,parts[1]);
                    fallback=dir;dir=next;
                }
            }catch(Exception e){recovered=true;Log("Unable to apply update. Restarting current version. "+e.Message);}
            finally{try{File.Delete(stage);}catch{}}
        }
    }
    [STAThread] static int Main(){
        try{Run();return 0;}catch(Exception e){Alert(e.Message);return 1;}
    }
}
