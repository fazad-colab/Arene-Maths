# -*- coding: utf-8 -*-
# Serveur local de l'Arène Mathématique (OmniMath) — v1.5.1
# Lancez ce fichier avec Pydroid 3, puis ouvrez Chrome sur http://localhost:8144
# (le port 8144 reste toujours le même). Rien ne sort de l'appareil.
import os, http.server, socketserver, webbrowser

PORT = 8144
RACINE = "/storage/emulated/0"


def est_arene(dossier):
    # une copie valide de l'Arène contient index.html, sw.js et src/hud.js
    return (os.path.isfile(os.path.join(dossier, "index.html"))
            and os.path.isfile(os.path.join(dossier, "sw.js"))
            and os.path.isfile(os.path.join(dossier, "src", "hud.js")))


def trouver_dossier():
    # 1) le dossier où se trouve serveur.py (cas normal : le zip est décompressé)
    ici = os.path.dirname(os.path.abspath(__file__)) if "__file__" in globals() else ""
    if ici and est_arene(ici):
        return ici, []
    # 2) sinon on cherche dans le stockage et on prend la copie la plus récente
    trouves = []
    for r, dirs, files in os.walk(RACINE):
        dirs[:] = [d for d in dirs if not d.startswith(".") and d != "Trash"]
        if "/.Trash" in r or "/Android/" in r:
            continue
        if "index.html" in files and "sw.js" in files and os.path.isfile(os.path.join(r, "src", "hud.js")):
            trouves.append(r)
    if not trouves:
        raise SystemExit("Aucun dossier de l'Arène trouvé (index.html + sw.js + src/hud.js)")
    trouves.sort(key=lambda p: os.path.getmtime(os.path.join(p, "index.html")), reverse=True)
    return trouves[0], trouves[1:]


class Handler(http.server.SimpleHTTPRequestHandler):
    extensions_map = {**http.server.SimpleHTTPRequestHandler.extensions_map,
                      ".webmanifest": "application/manifest+json", ".js": "text/javascript",
                      ".mjs": "text/javascript", ".svg": "image/svg+xml", ".css": "text/css"}

    def end_headers(self):
        # toujours la dernière version du jeu (pas de vieux fichiers en cache)
        self.send_header("Cache-Control", "no-cache")
        super().end_headers()

    def do_GET(self):
        # /reset : désinscrit le service worker et vide le cache hors ligne (la progression est conservée), puis rouvre le jeu
        if self.path.split("?")[0] == "/reset":
            page = (b"<!doctype html><meta charset=utf-8><body style='background:#0f1424;color:#e2e8f0;font:18px sans-serif;padding:20px'>"
                    b"Nettoyage\xe2\x80\xa6<script>(async()=>{try{for(const r of await navigator.serviceWorker.getRegistrations())await r.unregister()}catch(e){}"
                    b"try{for(const k of await caches.keys())await caches.delete(k)}catch(e){}location.replace('/')})()</script>")
            self.send_response(200)
            self.send_header("Content-Type", "text/html; charset=utf-8")
            self.send_header("Content-Length", str(len(page)))
            self.end_headers()
            self.wfile.write(page)
            return
        super().do_GET()

    def log_message(self, fmt, *a):
        # une ligne par requête : si la page reste noire, on voit ici ce qui manque ou bloque
        print(self.path, a[1] if len(a) > 1 else "")


dossier, autres = trouver_dossier()
print("Dossier utilisé :", dossier)
if autres:
    print("Autres copies ignorées :", autres)
if not os.path.isfile(os.path.join(dossier, "vendor", "katex", "katex.min.js")):
    print("Attention : vendor/katex/ absent, les formules s'afficheront en LaTeX brut")

os.chdir(dossier)
# Serveur à fils multiples : Chrome ouvre plusieurs connexions à la fois (page, modules, service worker) ;
# un serveur à un seul fil restait bloqué sur une connexion inactive et la page restait noire.
class Serveur(socketserver.ThreadingMixIn, socketserver.TCPServer):
    daemon_threads = True
    allow_reuse_address = True
    request_queue_size = 64


srv = Serveur(("127.0.0.1", PORT), Handler)
url = "http://localhost:%d/reset" % PORT
print("Ouvrez Chrome sur", url, "(nettoie le cache à chaque ouverture)")
print("Pour l'application installée : désinstallez l'ancienne, rouvrez cette adresse, puis « Installer l'application ».")
try:
    webbrowser.open(url)
except Exception:
    pass
srv.serve_forever()
