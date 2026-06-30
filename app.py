import os
# pyrefly: ignore [missing-import]
from flask import Flask, request, jsonify, session, render_template
from flask_cors import CORS
from database import Database

app = Flask(__name__)
app.secret_key = 'joyeria_secreta_local_key'
# Permitir peticiones desde Electron (incluso file://) y enviar credenciales si es necesario
CORS(app, supports_credentials=True, resources={r"/api/*": {"origins": "*"}})

db = Database()

@app.route('/')
def index():
    return render_template('index.html')


# Helper para validar rol de admin
def check_admin(request_headers=None):
    # En Electron, podemos usar una cabecera para identificar el rol si las cookies fallan
    if request_headers:
        role = request_headers.get('X-User-Role')
        if role == 'admin':
            return True
    return session.get('role') == 'admin'

# --- Endpoints de Autenticación ---
@app.route('/api/login', methods=['POST'])
def login():
    data = request.json
    if not data or 'username' not in data or 'password' not in data:
        return jsonify({'error': 'Faltan credenciales'}), 400
        
    user = db.authenticate_user(data['username'], data['password'])
    if user:
        # Guardar en sesión Flask
        session['user_id'] = user['id']
        session['username'] = user['username']
        session['name'] = user['name']
        session['role'] = user['role']
        return jsonify({
            'success': True,
            'user': {
                'id': user['id'],
                'username': user['username'],
                'name': user['name'],
                'role': user['role']
            }
        })
    return jsonify({'success': False, 'error': 'Usuario o contraseña incorrectos'}), 401

@app.route('/api/logout', methods=['POST'])
def logout():
    session.clear()
    return jsonify({'success': True})

@app.route('/api/current_user', methods=['GET'])
def current_user():
    if 'user_id' in session:
        return jsonify({
            'logged_in': True,
            'user': {
                'id': session['user_id'],
                'username': session['username'],
                'name': session['name'],
                'role': session['role']
            }
        })
    return jsonify({'logged_in': False}), 401


# --- Endpoints de Productos (Inventario) ---
@app.route('/api/products', methods=['GET', 'POST'])
def manage_products():
    if request.method == 'GET':
        products = db.list_products()
        return jsonify(products)
        
    elif request.method == 'POST':
        data = request.json
        required = ['barcode', 'name', 'category', 'price', 'stock']
        if not data or not all(k in data for k in required):
            return jsonify({'error': 'Faltan campos obligatorios'}), 400
            
        product_id = db.create_product(
            barcode=data['barcode'],
            name=data['name'],
            description=data.get('description', ''),
            category=data['category'],
            weight_gr=float(data.get('weight_gr', 0.0) or 0.0),
            metal=data.get('metal', ''),
            price=float(data['price']),
            stock=int(data['stock'])
        )
        if product_id:
            return jsonify({'success': True, 'id': product_id}), 201
        return jsonify({'error': 'El código de barras ya existe'}), 400

@app.route('/api/products/<int:product_id>', methods=['PUT', 'DELETE'])
def update_delete_product(product_id):
    if request.method == 'PUT':
        data = request.json
        required = ['barcode', 'name', 'category', 'price', 'stock']
        if not data or not all(k in data for k in required):
            return jsonify({'error': 'Faltan campos obligatorios'}), 400
            
        success = db.update_product(
            product_id=product_id,
            barcode=data['barcode'],
            name=data['name'],
            description=data.get('description', ''),
            category=data['category'],
            weight_gr=float(data.get('weight_gr', 0.0) or 0.0),
            metal=data.get('metal', ''),
            price=float(data['price']),
            stock=int(data['stock'])
        )
        if success:
            return jsonify({'success': True})
        return jsonify({'error': 'Error al actualizar producto. ¿Código duplicado?'}), 400
        
    elif request.method == 'DELETE':
        success = db.delete_product(product_id)
        if success:
            return jsonify({'success': True})
        return jsonify({'error': 'No se pudo eliminar el producto'}), 400

@app.route('/api/products/barcode/<barcode>', methods=['GET'])
def get_product_by_barcode(barcode):
    product = db.get_product_by_barcode(barcode)
    if product:
        return jsonify(product)
    return jsonify({'error': 'Producto no encontrado'}), 404


@app.route('/api/products/<int:product_id>/movements', methods=['GET'])
def get_product_movements(product_id):
    if 'user_id' not in session and not request.headers.get('X-User-Role'):
        return jsonify({'error': 'No autorizado'}), 401
        
    movements = db.get_product_movements(product_id)
    if movements:
        return jsonify(movements)
    return jsonify({'error': 'Producto no encontrado'}), 404


@app.route('/api/products/movements', methods=['GET'])
def get_all_movements():
    if 'user_id' not in session and not request.headers.get('X-User-Role'):
        return jsonify({'error': 'No autorizado'}), 401
    movements = db.get_all_product_movements()
    return jsonify(movements)


# --- Endpoints de Ventas (POS) ---
@app.route('/api/sales', methods=['GET', 'POST'])
def manage_sales():
    if request.method == 'GET':
        sales = db.list_sales()
        return jsonify(sales)
        
    elif request.method == 'POST':
        data = request.json
        required = ['items', 'total', 'payment_method']
        if not data or not all(k in data for k in required):
            return jsonify({'error': 'Faltan campos obligatorios en venta'}), 400
            
        # Determinar usuario que realiza la venta
        # (Prioridad al parámetro enviado por el frontend por robustez en Electron)
        user_id = data.get('user_id') or session.get('user_id')
        if not user_id:
            return jsonify({'error': 'Sesión no válida o usuario no especificado'}), 401
            
        sale_id = db.register_sale(
            user_id=user_id,
            items=data['items'],
            total=float(data['total']),
            payment_method=data['payment_method'],
            cash_received=float(data.get('cash_received', 0.0)),
            card_received=float(data.get('card_received', 0.0)),
            change_given=float(data.get('change_given', 0.0)),
            customer_name=data.get('customer_name', ''),
            card_folio=data.get('card_folio', '')
        )
        if sale_id:
            return jsonify({'success': True, 'sale_id': sale_id}), 201
        return jsonify({'error': 'Error al procesar la venta'}), 500

@app.route('/api/sales/<int:sale_id>', methods=['GET'])
def get_sale_details(sale_id):
    sale = db.get_sale(sale_id)
    if sale:
        return jsonify(sale)
    return jsonify({'error': 'Venta no encontrada'}), 404


# --- Endpoints de Taller (Órdenes de Fabricación) ---
@app.route('/api/custom_orders', methods=['GET', 'POST'])
def manage_custom_orders():
    if request.method == 'GET':
        orders = db.list_custom_orders()
        return jsonify(orders)
        
    elif request.method == 'POST':
        data = request.json
        required = ['customer_name', 'customer_phone', 'details', 'total_price', 'deposit', 'delivery_date']
        if not data or not all(k in data for k in required):
            return jsonify({'error': 'Faltan campos obligatorios de la orden'}), 400
            
        user_id = data.get('user_id') or session.get('user_id')
        if not user_id:
            return jsonify({'error': 'Usuario no autenticado'}), 401
            
        payment_method = data.get('payment_method', 'efectivo')
        order_id = db.create_custom_order(
            customer_name=data['customer_name'],
            customer_phone=data['customer_phone'],
            details=data['details'],
            metal=data.get('metal', ''),
            weight_estimated=float(data.get('weight_estimated', 0.0) or 0.0),
            total_price=float(data['total_price']),
            deposit=float(data['deposit']),
            payment_method=payment_method,
            delivery_date=data['delivery_date'],
            created_by=user_id
        )
        if order_id:
            return jsonify({'success': True, 'order_id': order_id}), 201
        return jsonify({'error': 'Error al crear orden en el taller'}), 500

@app.route('/api/custom_orders/<int:order_id>', methods=['GET'])
def get_custom_order_details(order_id):
    order = db.get_custom_order(order_id)
    if order:
        return jsonify(order)
    return jsonify({'error': 'Orden de taller no encontrada'}), 404

@app.route('/api/custom_orders/<int:order_id>/payment', methods=['POST'])
def add_custom_order_payment(order_id):
    data = request.json
    if not data or 'amount' not in data or 'payment_method' not in data:
        return jsonify({'error': 'Faltan datos del abono'}), 400
        
    success = db.add_custom_order_payment(
        order_id=order_id,
        amount=float(data['amount']),
        payment_method=data['payment_method']
    )
    if success:
        return jsonify({'success': True})
    return jsonify({'error': 'Error al registrar el abono'}), 500

@app.route('/api/custom_orders/<int:order_id>/status', methods=['PUT'])
def update_custom_order_status(order_id):
    data = request.json
    if not data or 'status' not in data:
        return jsonify({'error': 'Falta el estado a actualizar'}), 400
        
    success = db.update_custom_order_status(order_id, data['status'])
    if success:
        return jsonify({'success': True})
    return jsonify({'error': 'Error al actualizar el estado'}), 500


# --- Endpoints de Usuarios (Solo Administradores) ---
@app.route('/api/users', methods=['GET', 'POST'])
def manage_users():
    if not check_admin(request.headers):
        return jsonify({'error': 'Acceso denegado. Se requiere administrador'}), 403
        
    if request.method == 'GET':
        users = db.list_users()
        return jsonify(users)
        
    elif request.method == 'POST':
        data = request.json
        required = ['username', 'password', 'name', 'role']
        if not data or not all(k in data for k in required):
            return jsonify({'error': 'Faltan campos obligatorios'}), 400
            
        user_id = db.create_user(
            username=data['username'],
            password=data['password'],
            name=data['name'],
            role=data['role']
        )
        if user_id:
            return jsonify({'success': True, 'id': user_id}), 201
        return jsonify({'error': 'El nombre de usuario ya existe'}), 400

@app.route('/api/users/<int:user_id>', methods=['PUT'])
def update_user(user_id):
    if not check_admin(request.headers):
        return jsonify({'error': 'Acceso denegado'}), 403
        
    data = request.json
    required = ['name', 'role', 'active']
    if not data or not all(k in data for k in required):
        return jsonify({'error': 'Faltan campos obligatorios'}), 400
        
    success = db.update_user(
        user_id=user_id,
        name=data['name'],
        role=data['role'],
        password=data.get('password'),
        active=int(data['active'])
    )
    if success:
        return jsonify({'success': True})
    return jsonify({'error': 'Error al actualizar usuario'}), 400


# --- Endpoints de Reportes ---
@app.route('/api/reports/summary', methods=['GET'])
def get_reports_summary():
    # En un entorno real se validaría que el usuario sea admin
    if not check_admin(request.headers):
        return jsonify({'error': 'Acceso denegado. Se requiere administrador'}), 403
        
    summary = db.get_sales_summary()
    return jsonify(summary)


# --- Endpoints de Configuración ---
@app.route('/api/settings', methods=['GET', 'POST'])
def manage_settings():
    if request.method == 'GET':
        settings = db.get_settings()
        return jsonify(settings)
        
    elif request.method == 'POST':
        if not check_admin(request.headers):
            return jsonify({'error': 'Acceso denegado. Se requiere administrador'}), 403
            
        data = request.json
        if not data:
            return jsonify({'error': 'Datos vacíos'}), 400
            
        success = db.update_settings(data)
        if success:
            return jsonify({'success': True})
        return jsonify({'error': 'Error al guardar configuraciones'}), 500


if __name__ == '__main__':
    # Atado estrictamente a localhost (127.0.0.1) para seguridad de red y evitar accesos web externos
    app.run(host='127.0.0.1', port=5000, debug=False)
