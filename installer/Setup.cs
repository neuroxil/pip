using Microsoft.Win32;
using System;
using System.Diagnostics;
using System.IO;
using System.IO.Compression;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Security.AccessControl;
using System.Security.Principal;
using System.Windows.Forms;

[assembly: AssemblyTitle("Pip Setup")]
[assembly: AssemblyProduct("Pip")]
[assembly: AssemblyVersion(SetupVersion.Assembly)]
[assembly: AssemblyFileVersion(SetupVersion.Assembly)]
[assembly: AssemblyInformationalVersion(SetupVersion.Product)]

static class Setup
{
    const string RegistryPath = @"Software\Microsoft\Windows\CurrentVersion\Uninstall\PipDesktop";
    const string RunAtLoginPath = @"Software\Microsoft\Windows\CurrentVersion\Run";
    static readonly string Programs = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.LocalApplicationData), "Programs");
    static readonly string Target = Path.Combine(Programs, "Pip");
    static readonly string Shortcut = Path.Combine(Environment.GetFolderPath(Environment.SpecialFolder.Programs), "Pip.lnk");
    static readonly string Executable = Path.Combine(Target, "Pip.exe");

    [STAThread]
    static int Main(string[] args)
    {
        try
        {
#if UNINSTALL
            return Uninstall(args);
#else
            if (args.Length == 1 && args[0] == "--verify-payload")
            {
                using (var archive = new ZipArchive(Resource("PipPayload.zip"), ZipArchiveMode.Read))
                {
                    return archive.GetEntry("Pip.exe") != null &&
                           archive.GetEntry("resources/app.asar") != null ? 0 : 3;
                }
            }
            Application.EnableVisualStyles();
            var start = MessageBox.Show("Install Pip for your Windows account?", "Pip Setup",
                MessageBoxButtons.OKCancel, MessageBoxIcon.Question);
            if (start != DialogResult.OK) return 0;
            Install();
            MessageBox.Show("Pip is ready. Open Pip from the Start menu.", "Pip Setup",
                MessageBoxButtons.OK, MessageBoxIcon.Information);
            return 0;
#endif
        }
        catch (Exception error)
        {
            if (args.Length == 1 && args[0] == "--verify-payload") return 2;
            MessageBox.Show(error.Message, "Pip Setup", MessageBoxButtons.OK, MessageBoxIcon.Error);
            return 1;
        }
    }

    static Stream Resource(string name)
    {
        var resource = Assembly.GetExecutingAssembly().GetManifestResourceStream(name);
        if (resource == null) throw new IOException("Pip Setup is missing " + name + ".");
        return resource;
    }

    static void CheckManagedTarget()
    {
        if (!Directory.Exists(Target)) return;
        if ((File.GetAttributes(Target) & FileAttributes.ReparsePoint) != 0 ||
            !File.Exists(Path.Combine(Target, "pip-install.marker")))
            throw new IOException("The Pip installation folder is already occupied by a different installation.");
    }

    static void CheckClosed()
    {
        foreach (var process in Process.GetProcessesByName("Pip"))
        {
            using (process)
            {
                string path;
                try { path = process.MainModule.FileName; }
                catch { continue; }
                if (String.Equals(path, Executable, StringComparison.OrdinalIgnoreCase))
                    throw new IOException("Quit Pip from its tray menu, then run Setup again.");
            }
        }
    }

    static void GrantRendererReadAccess(string staging)
    {
        var security = Directory.GetAccessControl(staging);
        foreach (var sid in new[] { "S-1-15-2-1", "S-1-15-2-2" })
        {
            security.AddAccessRule(new FileSystemAccessRule(
                new SecurityIdentifier(sid), FileSystemRights.ReadAndExecute,
                InheritanceFlags.ContainerInherit | InheritanceFlags.ObjectInherit,
                PropagationFlags.None, AccessControlType.Allow));
        }
        Directory.SetAccessControl(staging, security);
    }

    static void Install()
    {
        CheckManagedTarget();
        CheckClosed();
        Directory.CreateDirectory(Programs);
        var staging = Path.Combine(Programs, "Pip-stage-" + Guid.NewGuid().ToString("N"));
        var backup = Path.Combine(Programs, "Pip-backup-" + Guid.NewGuid().ToString("N"));
        Directory.CreateDirectory(staging);
        try
        {
            GrantRendererReadAccess(staging);
            using (var archive = new ZipArchive(Resource("PipPayload.zip"), ZipArchiveMode.Read))
                archive.ExtractToDirectory(staging);
            using (var source = Resource("PipUninstall.exe"))
            using (var destination = File.Create(Path.Combine(staging, "Uninstall Pip.exe")))
                source.CopyTo(destination);
            File.WriteAllText(Path.Combine(staging, "pip-install.marker"), "Pip Desktop");
            if (Directory.Exists(Target)) Directory.Move(Target, backup);
            try { Directory.Move(staging, Target); }
            catch
            {
                if (Directory.Exists(backup) && !Directory.Exists(Target)) Directory.Move(backup, Target);
                throw;
            }
            CreateShortcut();
            using (var key = Registry.CurrentUser.CreateSubKey(RegistryPath))
            {
                key.SetValue("DisplayName", "Pip");
                key.SetValue("DisplayVersion", SetupVersion.Product);
                key.SetValue("DisplayIcon", Executable);
                key.SetValue("InstallLocation", Target);
                key.SetValue("UninstallString", "\"" + Path.Combine(Target, "Uninstall Pip.exe") + "\"");
                key.SetValue("NoModify", 1);
                key.SetValue("NoRepair", 1);
            }
            if (Directory.Exists(backup)) Directory.Delete(backup, true);
        }
        finally
        {
            if (Directory.Exists(staging)) Directory.Delete(staging, true);
        }
    }

    static void CreateShortcut()
    {
        var type = Type.GetTypeFromProgID("WScript.Shell", true);
        dynamic shell = Activator.CreateInstance(type);
        dynamic link = shell.CreateShortcut(Shortcut);
        try
        {
            link.TargetPath = Executable;
            link.WorkingDirectory = Target;
            link.IconLocation = Path.Combine(Target, "pip.ico");
            link.Description = "Pip desktop cat";
            link.Save();
        }
        finally
        {
            Marshal.FinalReleaseComObject(link);
            Marshal.FinalReleaseComObject(shell);
        }
    }

    static int Uninstall(string[] args)
    {
        CheckManagedTarget();
        if (!Directory.Exists(Target)) return 0;
        if (args.Length == 2 && args[0] == "--remove")
        {
            int parent;
            if (!Int32.TryParse(args[1], out parent)) return 1;
            try { using (var process = Process.GetProcessById(parent)) process.WaitForExit(8000); }
            catch (ArgumentException) {}
            CheckClosed();
            Directory.Delete(Target, true);
            File.Delete(Shortcut);
            Registry.CurrentUser.DeleteSubKeyTree(RegistryPath, false);
            using (var key = Registry.CurrentUser.OpenSubKey(RunAtLoginPath, true))
            {
                if (key != null) key.DeleteValue("PipDesktop", false);
            }
            MessageBox.Show("Pip was removed. Your local notes, reminders, and chats were kept.", "Pip Setup");
            return 0;
        }
        CheckClosed();
        if (MessageBox.Show("Remove Pip from your Windows account?", "Uninstall Pip", MessageBoxButtons.OKCancel) != DialogResult.OK)
            return 0;
        var scratch = Path.Combine(Path.GetTempPath(), "Pip-remove-" + Guid.NewGuid().ToString("N") + ".exe");
        File.Copy(Assembly.GetExecutingAssembly().Location, scratch);
        Process.Start(new ProcessStartInfo(scratch, "--remove " + Process.GetCurrentProcess().Id) { UseShellExecute = false });
        return 0;
    }
}
