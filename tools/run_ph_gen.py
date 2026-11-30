"""Runner CLI : exécute ph_blender_gen.py dans Blender --background avec PROJECT_ROOT.

Le générateur attend PROJECT_ROOT dans ses globales (le MCP Blender le passait ainsi).
Usage :
  blender --background --python tools/run_ph_gen.py
"""
import os

HERE = os.path.dirname(os.path.abspath(__file__))
PROJECT_ROOT = os.path.dirname(HERE)
GEN = os.path.join(HERE, 'ph_blender_gen.py')

g = {
    'PROJECT_ROOT': PROJECT_ROOT,
    '__file__': GEN,
    '__name__': '__main__',
}
with open(GEN, encoding='utf-8') as fh:
    src = fh.read()
exec(compile(src, GEN, 'exec'), g)
print('[run_ph_gen] génération terminée')
