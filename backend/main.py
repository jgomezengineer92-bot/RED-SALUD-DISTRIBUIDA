from flask import Flask, request, jsonify
import couchdb

app = Flask(__name__)

# Conexión local al nodo (esto cambiará según la sede)
couch = couchdb.Server('http://admin:admin@localhost:5984/')
db_name = 'historias_clinicas'

if db_name not in couch:
    couch.create(db_name)

@app.route('/paciente', methods=['POST'])
def crear_paciente():
    data = request.json
    db = couch[db_name]
    doc_id, doc_rev = db.save(data)
    return jsonify({"status": "success", "id": doc_id}), 201

if __name__ == '__main__':
    app.run(port=5000, debug=True)