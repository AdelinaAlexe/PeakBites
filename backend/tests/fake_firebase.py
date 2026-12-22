"""In-memory replacement for FirebaseService, with the same methods, used by the tests."""
import copy
import itertools


class FakeFirebase:
    def __init__(self):
        self.root = {}
        self.ids = itertools.count(1)

    # ---------- path helpers

    @staticmethod
    def _parts(node, item_id=None):
        parts = [p for p in node.split('/') if p]
        return parts + [item_id] if item_id else parts

    def _get(self, parts):
        current = self.root
        for part in parts:
            if not isinstance(current, dict) or part not in current:
                return None
            current = current[part]
        return copy.deepcopy(current)

    def _parent(self, parts, create=True):
        current = self.root
        for part in parts[:-1]:
            if part not in current:
                if not create:
                    return None
                current[part] = {}
            current = current[part]
        return current

    @staticmethod
    def _field(item, field):
        for part in field.split('/'):
            if not isinstance(item, dict):
                return None
            item = item.get(part)
        return item

    @staticmethod
    def _clean(value):
        # like Firebase: no null values and no empty containers
        if isinstance(value, dict):
            value = {k: FakeFirebase._clean(v) for k, v in value.items() if v is not None}
            return {k: v for k, v in value.items() if v not in ({}, [])}
        return copy.deepcopy(value)

    # ---------- FirebaseService API

    def get_all(self, node):
        data = self._get(self._parts(node)) or {}
        return [{**value, 'id': key} for key, value in data.items()]

    def get_by_id(self, node, item_id):
        data = self._get(self._parts(node, item_id))
        return {**data, 'id': item_id} if isinstance(data, dict) else None

    def find_by(self, node, field, value):
        return [item for item in self.get_all(node) if self._field(item, field) == value]

    def create(self, node, data):
        item_id = f'id{next(self.ids)}'
        self.set(node, item_id, {k: v for k, v in data.items() if k != 'id'})
        return item_id

    def set(self, node, item_id, data):
        parts = self._parts(node, item_id)
        data = self._clean(data)
        if data in ({}, None):
            self.delete(node, item_id)
        else:
            self._parent(parts)[parts[-1]] = data

    def update(self, node, item_id, data):
        parts = self._parts(node, item_id)
        target = self._parent(parts).setdefault(parts[-1], {})
        target.update(self._clean(data))

    def delete(self, node, item_id):
        parts = self._parts(node, item_id)
        parent = self._parent(parts, create=False)
        if parent is not None:
            parent.pop(parts[-1], None)

    def exists(self, node, item_id):
        return self._get(self._parts(node, item_id)) is not None

    def get_user_by_email(self, email):
        users = self.find_by('utilizatori', 'email', email.strip().lower())
        return users[0] if users else None
