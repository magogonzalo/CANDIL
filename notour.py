# Las pruebas antiguas corren sin el recorrido automático
from playwright.sync_api import Browser
_new = Browser.new_context
def _ctx(self, *a, **k):
    c = _new(self, *a, **k); c.add_init_script("try { localStorage.candilTour = 'off' } catch {}"); return c
Browser.new_context = _ctx
