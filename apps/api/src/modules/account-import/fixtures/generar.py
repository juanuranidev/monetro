# Genera las fixtures con datos INVENTADOS, con el mismo formato que el resumen y el Excel de Santander.
# Se corre una sola vez: python generar.py
import openpyxl

LINES = [
    "Mi resumen de cuenta",
    "TITULAR DE PRUEBA",
    "CUIL: 20-00000000-0",
    "CBU: 0720000000000000000002",
    "Cuenta 000-123456/7",
    "Saldo total al 26/11/26 *",
    "Total en pesos Total en dolares",
    "$ 1.234.567,89  U$S 0,00",
    "Banco Santander Argentina S.A. es una sociedad anonima.",
    "Inversiones  Periodo de movimientos",
    "Plazos Fijos",
    "Inicio Cierre Plazo Numero T.N.A TEA/TEM* Monto Intereses Impuestos A cobrar",
    "13/11/26 15/11/27 365 12345-678 25,00% 22,33% $ 1.000.000,00 $ 250.000,00 $ 0,00 $ 1.250.000,00",
    "365  12345-678",
    "Tarjetas",
    "Tarjeta Santander Visa Credito",
    "Limites",
    "Compras",
    "$ 1.500.000,00",
    "Total consumos TITULAR DE PRUEBA | Tarjeta terminada en 4242",
    "Fecha Comprobante Descripcion Pesos Dolares",
    "06/07/26 123456 Comercio de prueba 05 de 06 $ 10.000,00",
    "31/10/26 123457 Servicio digital usd 5,99 U$S 5,99",
    "02/11/26 123458 Cafeteria de prueba $ 2.500,50",
    "Consumos totales $ 12.500,50 U$S 5,99",
]


def esc(s):
    return s.replace("\\", "\\\\").replace("(", "\\(").replace(")", "\\)")


content = "BT /F1 11 Tf 40 780 Td 14 TL\n" + "\n".join(f"({esc(l)}) Tj T*" for l in LINES) + "\nET"
objs = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>",
    f"<< /Length {len(content.encode('latin-1'))} >>\nstream\n{content}\nendstream",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
]
out = b"%PDF-1.4\n"
offsets = []
for i, o in enumerate(objs, 1):
    offsets.append(len(out))
    out += f"{i} 0 obj\n{o}\nendobj\n".encode("latin-1")
xref = len(out)
out += f"xref\n0 {len(objs) + 1}\n0000000000 65535 f \n".encode()
for off in offsets:
    out += f"{off:010d} 00000 n \n".encode()
out += f"trailer\n<< /Size {len(objs) + 1} /Root 1 0 R >>\nstartxref\n{xref}\n%%EOF\n".encode()
with open("resumen-cuenta-inventado.pdf", "wb") as fh:
    fh.write(out)

wb = openpyxl.Workbook()
ws = wb.active
ws.title = "UltimosMovimientos"
ws["B2"] = "Cuenta única"
ws["C2"] = "000-123456/7"
ws["B3"] = "Moneda"
ws["C3"] = "Pesos"
ws["B5"] = "Últimos movimientos"
HEADER = ["Fecha", "Sucursal origen", "Descripción", "Referencia", "Caja de Ahorro", "Cuenta Corriente", "Saldo"]
for j, h in enumerate(HEADER):
    ws.cell(row=6, column=2 + j, value=h)
ROWS = [
    ("25/11/2026", "001 - CENTRAL", "Transferencia recibida de prueba", "12345678", 1500.5, None, None),
    ("24/11/2026", "001 - CENTRAL", "Envio de dinero de prueba", "12345679", -300, None, None),
    ("13/11/2026", "001 - CENTRAL", "Constitucion de plazo fijo", "12345680", -1000000, None, None),
]
for i, r in enumerate(ROWS):
    for j, v in enumerate(r):
        ws.cell(row=7 + i, column=2 + j, value=v)
wb.save("movimientos-cuenta-inventado.xlsx")
print("ok")
