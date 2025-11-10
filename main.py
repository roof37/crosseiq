from flask import Flask, render_template
import webbrowser
import mysql.connector

# Initialize Flask app
app = Flask(__name__)

# Home route
@app.route('/')
@app.route('/home')
def home():
    try:
        return render_template('index.html')
    except Exception as e:
        return f"Error loading template: {e}"

@app.route('/scouting')
def scouting():
    try:
        return render_template('scouting.html')
    except Exception as e:
        return f"Error loading template: {e}"

@app.route('/contact')
def contact():
    try:
        return render_template('contact.html')
    except Exception as e:
        return f"Error loading template: {e}"

import mysql.connector

conn = mysql.connector.connect(
    host="gateway01.us-east-1.prod.aws.tidbcloud.com",
    port=4000,              # or your TiDB Cloud port
    user="7S4cV83ojJjfTib.root",
    password="Jh6KUFIGTLwJlMco",
    database="test",
    ssl_ca="/etc/ssl/cert.pem.pem"  # optional if TiDB Cloud
)
cursor = conn.cursor()

# Run the app
if __name__ == "__main__":
    url = "http://127.0.0.1:4000/home"
    print(f"Starting server at {url}")
    try:
        webbrowser.open(url)
    except:
        print("Could not open browser automatically.")
    app.run(host='127.0.0.1', port=4000, debug=True)