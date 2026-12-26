# Pont PythonAnywhere : remplace le « bottle_app.py » créé par défaut dans ~/mysite.
# Le fichier WSGI de PythonAnywhere fait « from bottle_app import application » : on lui donne le serveur du Robot Chérif.
# Les secrets (SECRET, ADMIN_KEY…) sont lus dans le fichier ~/mysite/.env — jamais dans le code.
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, 'server'))

from wsgi import application  # noqa: E402,F401
