import firebase_admin
from firebase_admin import credentials, db

from config import Config

# database nodes
UTILIZATORI = 'utilizatori'
PREFERINTE = 'preferinte'
LOCALURI = 'localuri'
TRASEE = 'trasee'
RECENZII = 'recenzii'
PROPUNERI = 'propuneri'


class FirebaseService:
    """Access to Firebase Realtime Database through the Admin SDK."""

    def __init__(self):
        try:
            firebase_admin.get_app()
        except ValueError:
            Config.validate()
            cred = credentials.Certificate(Config.FIREBASE_CREDENTIALS_PATH)
            firebase_admin.initialize_app(cred, {'databaseURL': Config.FIREBASE_DATABASE_URL})

    @staticmethod
    def _ref(node, item_id=None):
        ref = db.reference(node)
        return ref.child(item_id) if item_id else ref

    @staticmethod
    def _to_list(data):
        if not data:
            return []
        # Firebase returns a list when the keys are consecutive numbers (e.g. ArcGIS ObjectIDs)
        items = enumerate(data) if isinstance(data, list) else data.items()
        return [{**value, 'id': str(key)} for key, value in items if value is not None]

    # ============= GENERIC =============

    def get_all(self, node):
        return self._to_list(self._ref(node).get())

    def get_by_id(self, node, item_id):
        data = self._ref(node, item_id).get()
        return {**data, 'id': item_id} if data else None

    def find_by(self, node, field, value):
        """Items where field == value. The field needs an .indexOn rule."""
        data = self._ref(node).order_by_child(field).equal_to(value).get()
        return self._to_list(data)

    def create(self, node, data):
        """Adds an item with a generated id and returns the id."""
        return self._ref(node).push(data).key

    def set(self, node, item_id, data):
        """Writes an item under a known id (overwrites it)."""
        self._ref(node, item_id).set(data)

    def update(self, node, item_id, data):
        """Changes only the given fields of an item."""
        self._ref(node, item_id).update(data)

    def delete(self, node, item_id):
        self._ref(node, item_id).delete()

    def exists(self, node, item_id):
        return self._ref(node, item_id).get(shallow=True) is not None

    # ============= UTILIZATORI =============

    def get_user_by_email(self, email):
        users = self.find_by(UTILIZATORI, 'email', email.strip().lower())
        return users[0] if users else None
