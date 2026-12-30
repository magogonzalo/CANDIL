// Candil para Windows y Mac: sirve la app incrustada y la abre en una ventana propia de Edge o Chrome
package main

import (
	_ "embed"
	"net"
	"net/http"
	"os"
	"os/exec"
	"path/filepath"
	"runtime"
)

//go:embed Candil.html
var page []byte

// El puerto es fijo para que los textos guardados se encuentren siempre
const addr = "127.0.0.1:47821"

func main() {
	l, err := net.Listen("tcp", addr)
	serving := err == nil
	if serving {
		go http.Serve(l, http.HandlerFunc(func(w http.ResponseWriter, r *http.Request) {
			w.Header().Set("Content-Type", "text/html; charset=utf-8")
			w.Write(page)
		}))
	}
	url := "http://" + addr + "/"
	home, _ := os.UserHomeDir()
	var browsers []string
	var profile string
	if runtime.GOOS == "darwin" {
		profile = filepath.Join(home, "Library", "Application Support", "Candil", "profile")
		for _, n := range []string{"Google Chrome", "Microsoft Edge", "Brave Browser", "Chromium"} {
			browsers = append(browsers, "/Applications/"+n+".app/Contents/MacOS/"+n)
		}
	} else {
		profile = filepath.Join(os.Getenv("LOCALAPPDATA"), "Candil")
		for _, base := range []string{os.Getenv("ProgramFiles(x86)"), os.Getenv("ProgramFiles"), os.Getenv("LOCALAPPDATA")} {
			if base != "" {
				browsers = append(browsers, filepath.Join(base, `Microsoft\Edge\Application\msedge.exe`), filepath.Join(base, `Google\Chrome\Application\chrome.exe`))
			}
		}
	}
	for _, path := range browsers {
		if _, err := os.Stat(path); err != nil {
			continue
		}
		cmd := exec.Command(path, "--app="+url, "--user-data-dir="+profile, "--no-first-run", "--disable-background-mode", "--window-size=1280,820")
		if cmd.Start() == nil {
			cmd.Wait() // el programa termina al cerrar la ventana
			return
		}
	}
	if runtime.GOOS == "darwin" {
		exec.Command("open", url).Start()
	} else {
		exec.Command("rundll32", "url.dll,FileProtocolHandler", url).Start()
	}
	if serving {
		select {}
	}
}
