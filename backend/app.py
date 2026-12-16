from flask import Flask, current_app, jsonify
from flask_cors import CORS
from flask_jwt_extended import JWTManager
from werkzeug.exceptions import HTTPException

from config import Config
from services.firebase_service import UTILIZATORI, FirebaseService


def create_app():
    Config.validate()

    app = Flask(__name__)
    app.config.from_object(Config)

    CORS(app, resources={r'/api/*': {'origins': 'http://localhost:4200'}})
    JWTManager(app)

    # one shared instance, routes read it from current_app.extensions['firebase']
    app.extensions['firebase'] = FirebaseService()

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


if __name__ == '__main__':
    create_app().run(port=Config.PORT, debug=Config.DEBUG)
