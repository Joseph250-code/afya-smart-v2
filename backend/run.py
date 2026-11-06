
import os

from . import create_app
from .routes.hospital_routes import hospital_bp


app = create_app()

if hospital_bp.name not in app.blueprints:
    app.register_blueprint(hospital_bp)


if __name__ == "__main__":
    app.run(
        host="0.0.0.0",
        port=int(os.getenv("PORT", 5000)),
        debug=app.config["DEBUG"]
    )
