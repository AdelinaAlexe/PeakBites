from flask import Flask, current_app, jsonify
from flask_cors import CORS
from flask_jwt_extended import JWTManager
from werkzeug.exceptions import HTTPException

from config import Config
from routes.admin_routes import admin_bp
from routes.auth_routes import auth_bp
from routes.itinerary_routes import itineraries_bp
from routes.localuri_routes import localuri_bp
from routes.preferences_routes import preferences_bp
from routes.review_routes import reviews_bp
from routes.stats_routes import stats_bp
from services.arcgis_service import ArcGISService
from services.firebase_service import UTILIZATORI, FirebaseService


def create_app(firebase=None, arcgis=None):
    """firebase, arcgis: optional replacements for the real services (used by the tests)."""
    if firebase is None:
        Config.validate()

    app = Flask(__name__)
    app.config.from_object(Config)

    # ng serve can be opened as localhost or 127.0.0.1
    CORS(app, resources={r'/api/*': {'origins': ['http://localhost:4200', 'http://127.0.0.1:4200']}})
    register_jwt_errors(JWTManager(app))

    # one shared instance, routes read it from current_app.extensions['firebase']
    app.extensions['firebase'] = firebase or FirebaseService()
    app.extensions['arcgis'] = arcgis or ArcGISService()

    for blueprint in (auth_bp, reviews_bp, itineraries_bp, preferences_bp, localuri_bp, admin_bp, stats_bp):
        app.register_blueprint(blueprint)

    @app.get('/api/health')
    def health():
        try:
            current_app.extensions['firebase'].exists(UTILIZATORI, 'ping')
        except Exception as error:
            detail = str(error) if current_app.debug else 'unavailable'
            return jsonify(status='error', firebase=detail), 503
        return jsonify(status='ok', firebase='connected')

    @app.errorhandler(HTTPException)
    def http_error(error):
        return jsonify(error=error.description), error.code

    return app


def register_jwt_errors(jwt):
    """Token errors in the same { error } format as the rest of the API."""
    message = 'Autentificare necesară sau token invalid.'

    @jwt.unauthorized_loader
    def missing_token(_reason):
        return jsonify(error=message), 401

    @jwt.invalid_token_loader
    def invalid_token(_reason):
        return jsonify(error=message), 401

    @jwt.expired_token_loader
    def expired_token(_header, _payload):
        return jsonify(error='Sesiunea a expirat. Autentifică-te din nou.'), 401


if __name__ == '__main__':
    create_app().run(port=Config.PORT, debug=Config.DEBUG)
