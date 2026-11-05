
from flask import Flask
from flask_cors import CORS

from config import Config
from extensions import init_extensions


def create_app():
    app = Flask(__name__)

    app.config.from_object(Config)

    CORS(
        app,
        origins=app.config.get("FRONTEND_URL", "http://localhost:5173").split(","),
        supports_credentials=True
    )

    init_extensions(app)

    @app.get("/")
    def home():
        return {
            "name": "Afya Smart V2 API",
            "status": "running",
            "version": "2.0.0"
        }

    @app.get("/api/health")
    def health():
        return {
            "status": "healthy"
        }

    return app

