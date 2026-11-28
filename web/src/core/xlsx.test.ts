import { strToU8, zipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import { detectKind } from './detect'
import { decodeXml, readXlsx } from './xlsx'

/** Construye un .xlsx mínimo en memoria. */
function makeXlsx(sheetXml: string, shared: string[] = []): Uint8Array {
  const sst = `<sst>${shared.map((s) => `<si><t xml:space="preserve">${s}</t></si>`).join('')}</sst>`
  return zipSync({
    'xl/workbook.xml': strToU8('<workbook><sheets><sheet name="Datos" sheetId="1" r:id="rId1"/></sheets></workbook>'),
    'xl/_rels/workbook.xml.rels': strToU8(
      '<Relationships><Relationship Id="rId1" Type="x" Target="worksheets/sheet1.xml"/></Relationships>'),
    'xl/sharedStrings.xml': strToU8(sst),
    'xl/worksheets/sheet1.xml': strToU8(`<worksheet><sheetData>${sheetXml}</sheetData></worksheet>`),
  })
}

describe('readXlsx', () => {
  it('lee cabeceras, textos compartidos, números, celdas vacías y en línea', () => {
    const xml =
      '<row r="1"><c r="A1" t="s"><v>0</v></c><c r="B1" t="s"><v>1</v></c><c r="C1" t="s"><v>2</v></c></row>' +
      '<row r="2"><c r="A2" t="s"><v>3</v></c><c r="C2"><v>12.5</v></c></row>' +
      '<row r="3"><c r="A3" t="inlineStr"><is><t>B&amp;C</t></is></c><c r="B3" t="b"><v>1</v></c><c r="C3" t="str"><v>x</v></c></row>'
    const sheet = readXlsx(makeXlsx(xml, ['_x000A_Artículo', 'Stock', 'Precio', 'SKU1']))
    expect(sheet.name).toBe('Datos')
    expect(sheet.headers).toEqual(['\nArtículo', 'Stock', 'Precio'])
    expect(sheet.rows).toEqual([
      { '\nArtículo': 'SKU1', Stock: null, Precio: 12.5 },
      { '\nArtículo': 'B&C', Stock: true, Precio: 'x' },
    ])
  })

  it('decodifica entidades y escapes de Excel', () => {
    expect(decodeXml('a &lt;b&gt; &#241; _x000D_')).toBe('a <b> ñ \r')
  })
})

describe('detectKind', () => {
  it('reconoce los cuatro ficheros', () => {
    expect(detectKind(['Artículo', 'Año Factura', 'Importe Neto', 'Unidades Venta'])).toBe('ventas')
    expect(detectKind(['\nArtículo', '\nStock', '\nCartera', '\nReservas'])).toBe('stock')
    expect(detectKind(['Artículo', 'Fecha Recepción', 'Unidades Stock'])).toBe('recepciones')
    expect(detectKind(['Empresa', 'Código Artículo', 'Unidades', 'Importe'])).toBe('inventario')
    expect(detectKind(['Foo', 'Bar'])).toBeNull()
  })
})

describe('writeXlsx', () => {
  it('se vuelve a leer igual (ida y vuelta)', async () => {
    const { writeXlsx } = await import('./xlsxWrite')
    const bytes = writeXlsx([{
      name: 'Pedido',
      columns: [{ header: 'SKU' }, { header: 'PEDIDO', format: 'int' }, { header: 'VALOR', format: 'eur' }],
      rows: [['A&B <1>', 3, 12.5], ['Ñandú', 0, null]],
    }])
    const sheet = readXlsx(bytes)
    expect(sheet.name).toBe('Pedido')
    expect(sheet.rows).toEqual([
      { SKU: 'A&B <1>', PEDIDO: 3, VALOR: 12.5 },
      { SKU: 'Ñandú', PEDIDO: 0, VALOR: null },
    ])
  })
})
