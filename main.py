from flask import Flask, render_template
from page1 import page1
import webbrowser
print("hi")

app = Flask(__name__)
app.register_blueprint(page1, url_prefix="")


@app.route("/home")
def home():
    return render_template('index.html')

@app.route("/page1")
def test():
    return render_template('page1.html')

if __name__ == "__main__":
    webbrowser.open("http://127.0.0.1:4000/home")
    
    # Run the Flask app
    app.run('127.0.0.1', 4000, debug=True)