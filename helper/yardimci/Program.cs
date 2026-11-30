// masa-yardimci.exe giris noktasi. Parametreler sampler.ps1'inkilerle ayni:
// -ParentPid <pid> -Target <dosya> -Restore <dosya> -Hwnd <tutamac> -HwndFile <dosya> -Pin <0|1> -Media -MediaCommand <dosya>
// Derleme: node tools/helper/build.js (Windows'taki .NET Framework 4.8 csc.exe; ek kurulum gerekmez).
using System;
using System.Text;

public static class MasaHelper {
    static int AppendStdin(string file) {
        try {
            string text = Console.In.ReadToEnd().Replace('\r', ' ').Replace('\n', ' ').Trim();
            if (text.Length > 0 && text.Length < 100000) System.IO.File.AppendAllText(file, text + "\n", new UTF8Encoding(false));
        } catch { }
        return 0;
    }
    public static int Main(string[] args) {
        try { Console.OutputEncoding = new UTF8Encoding(false); } catch { }
        long parent = 0, hwnd = 0;
        string target = "", restore = "", hwndFile = "", command = "";
        int pin = 1;
        bool media = false;
        for (int i = 0; i < args.Length; i++) {
            string a = args[i].ToLowerInvariant();
            string next = i + 1 < args.Length ? args[i + 1] : "";
            switch (a) {
                case "-parentpid": long.TryParse(next, out parent); i++; break;
                case "-target": target = next; i++; break;
                case "-restore": restore = next; i++; break;
                case "-hwnd": long.TryParse(next, out hwnd); i++; break;
                case "-hwndfile": hwndFile = next; i++; break;
                case "-pin": int.TryParse(next, out pin); i++; break;
                case "-mediacommand": command = next; i++; break;
                case "-media": media = true; break;
                case "-version": Console.WriteLine("masa-yardimci 1"); return 0;
                // Claude Code kancasi: girdideki tek JSON olayini dosyanin sonuna bir satir olarak ekler, cikar.
                case "-appendstdin": return AppendStdin(next);
            }
        }
        MasaSampler.Open();
        MasaCommands.Start(parent); // Masa'nin komutlari standart girdiden (ses, pencereler)
        if (media) MasaMedia.Start(parent, command);
        MasaSampler.Run(parent, target, restore, hwnd, hwndFile, pin);
        return 0;
    }
}
