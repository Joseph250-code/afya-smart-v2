from .routes import auth_bp, patient_bp

app.register_blueprint(auth_bp)
app.register_blueprint(patient_bp)
