"""Gera as planilhas de teste da importação de escalas (requer openpyxl).

Uso: python3 tests/fixtures/make-xlsx-fixtures.py
Depois, atualize tests/fixtures/xlsx-fixtures.ts com o base64 dos arquivos.
"""
import datetime
from pathlib import Path

import openpyxl

HERE = Path(__file__).parent

# Grade: dois blocos semanais; datas como data real e como texto "Seg 08/02".
wb = openpyxl.Workbook()
ws = wb.active
ws.title = 'Escala Fev'
ws.append(['Escala de fevereiro'])
ws.append(['Funcionário', datetime.date(2027, 2, 1), datetime.date(2027, 2, 2), datetime.date(2027, 2, 3)])
ws.append(['Ana Souza', '18:00-02:00 (1h)', 'Folga', 'Noite'])
ws.append(['Bruno', '10-14 / 18-22', 'BH', None])
ws.append([])
ws.append(['Funcionário', 'Seg 08/02', 'Ter 09/02'])
ws.append(['Ana Souza', 'Férias', 'Férias'])
ws.append(['Bruno', 'xyz', '18h às 2h int 60'])
wb.create_sheet('Vazia')
wb.save(HERE / 'escala-grade.xlsx')

# Lista: modelo padrão, com células de data e de hora.
wb = openpyxl.Workbook()
ws = wb.active
ws.title = 'Modelo'
ws.append(['Funcionário', 'Matrícula', 'Data', 'Tipo', 'Entrada', 'Saída', 'Intervalo (min)', 'Especial', 'Observação'])
ws.append(['Ana Souza', None, datetime.date(2027, 2, 1), 'Trabalho', datetime.time(18, 0), datetime.time(2, 0), 60, 'Sim', 'Abertura'])
ws.append(['Qualquer', 'M-02', '02/02/2027', 'Folga', None, None, None, None, None])
ws.append([None] * 9)
ws.append(['Ana Souza', None, datetime.date(2027, 2, 3), None, '10:00', None, None, None, None])
for cell in ('E2', 'F2'):
    ws[cell].number_format = 'hh:mm'
wb.save(HERE / 'escala-lista.xlsx')
