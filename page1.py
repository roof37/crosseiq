from flask import Flask, request, render_template, Blueprint

app = Flask(__name__)
page1 = Blueprint("page1", __name__, static_folder="static", template_folder="templates")