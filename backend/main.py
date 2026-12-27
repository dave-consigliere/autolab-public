# Fonctionne depuis la racine (backend.main:app) comme depuis ce dossier (main:app).
if __package__:
    from .app.factory import create_app
else:
    from app.factory import create_app

app = create_app()
