# Lancement local (essais) : python3 server/run_local.py   → http://127.0.0.1:8787
import os
from wsgiref.simple_server import make_server, WSGIRequestHandler
from wsgi import application, VERSION

class Quiet(WSGIRequestHandler):
    def log_message(self, *a):
        pass

if __name__ == '__main__':
    port = int(os.environ.get('PORT', '8787'))
    print('Robot Chérif (Python) %s sur le port %d' % (VERSION, port), flush=True)
    make_server(os.environ.get('HOST', '127.0.0.1'), port, application, handler_class=Quiet).serve_forever()
