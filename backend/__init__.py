import os
from dotenv import load_dotenv
from flask import Flask, jsonify
from flask_cors import CORS


load_dotenv()

from .config import Config
from .extensions import init_extensions


def create_app():
    app = Flask(__name__)

    app.config.from_object(Config)
    Config.validate()

    allowed_origins = [
        origin.strip()
        for origin in app.config["FRONTEND_URL"].split(",")
        if origin.strip()
    ]

    CORS(
        app,
        origins=allowed_origins,
        supports_credentials=True,
        allow_headers=[
            "Content-Type",
            "Authorization",
            "X-Hospital-ID"
        ],
        methods=[
            "GET",
            "POST",
            "PUT",
            "PATCH",
            "DELETE",
            "OPTIONS"
        ]
    )

    init_extensions(app)

    from .routes import auth_bp

    app.register_blueprint(auth_bp)

    @app.get("/")
    def home():
        return jsonify({
            "name": "Afya Smart V2 API",
            "status": "running",
            "version": "2.0.0"
        })

    @app.get("/api/health")
    def health():
        return jsonify({
            "status": "healthy"
        })

    return app
