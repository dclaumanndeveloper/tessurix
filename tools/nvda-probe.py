# Private portable NVDA test profile. Save only known UI labels, never raw speech.
import globalPluginHandler
from speech.extensions import pre_speech
from pathlib import Path
import api
import os
import json

class GlobalPlugin(globalPluginHandler.GlobalPlugin):
    def __init__(self):
        super().__init__()
        self.out = Path(os.environ["TESSURIX_NVDA_OUT"])
        self.out.write_text("ready\n", encoding="utf8")
        pre_speech.register(self.on_speech)

    def on_speech(self, speechSequence, **kwargs):
        fg = api.getForegroundObject()
        if not fg or os.environ["TESSURIX_NVDA_TITLE"] not in (fg.name or ""):
            return
        words = " ".join(s for s in speechSequence if isinstance(s, str)).casefold()
        allowed = ["prazo","notificações","tamanho da gaveta","abrir gaveta","tamanho do painel","área personalizada","receber avisos","básico","volume","use um nome curto","notas","código de seis dígitos","departamento","equipe","comandos","escolher área","arquivar","preferências"] + ["filtrar componentes","salvar","modo compacto","abrir diálogo","novo projeto","fechar","design","engenharia","produto","botão","button","checkbox","caixa de seleção","diálogo","dialog","marcado","checked","página de propriedades","aba","tab","selecionado","selected","edit","edição","switch","alternância"]
        hits = [s for s in allowed if s in words]
        if hits:
            with self.out.open("a", encoding="utf8") as f:
                f.write(json.dumps(hits)+"\n")

    def terminate(self):
        pre_speech.unregister(self.on_speech)
        super().terminate()

