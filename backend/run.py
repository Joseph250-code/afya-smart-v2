
import os
from dotenv import load_dotenv
from flask import jsonify

from config import Config
from extensions import init_extensions

load_dotenv()

from flask import Flask
from flask_cors import CORS

def create_app():
    app = Flask(__name__)
    app.config.from_object(Config)

    CORS(
        app,
        origins=os.getenv("FRONTEND_URL", "http://localhost:5173").split(","),
        supports_credentials=True
    )

    init_extensions(app)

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

app = create_app()

if __name__ == "__main__":
    app.run(
        host="0.0.0.0",
        port=int(os.getenv("PORT", 5000)),
        debug=app.config["DEBUG"]
    )
