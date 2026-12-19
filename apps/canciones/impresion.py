"""
Módulo de preparación e impresión de canciones para atril (A4).
Reutiliza íntegramente el parser musical existente (parser.py) y el generador
procedural de diagramas SVG (diagramas.py), sin duplicar lógica musical.
"""

import math
from dataclasses import dataclass, field
from typing import Any, Dict, List, Optional, Tuple
from django.utils.safestring import mark_safe

from apps.canciones.parser import (
    LineaMusical,
    parse_cancion,
    render_linea_html,
    determinar_preferencia_alteraciones,
    transponer_tonalidad,
)
from apps.canciones.diagramas import (
    extraer_acordes_con_figuras,
    buscar_digitacion,
    generar_svg_acorde,
    es_afinacion_estandar,
)


# Tamaños de letra permitidos (en puntos tipográficos). Nunca bajar de 14 pt.
TAMANOS_IMPRESION: Dict[str, int] = {
    'normal': 14,
    'grande': 16,
    'extra': 18,
}

DISTRIBUCIONES_VALIDAS = {'auto', '1col', '2col'}

# Capacidad aproximada de caracteres monoespaciados por ancho útil A4 (188mm)
LIMITE_CHARS_1COL_POR_PT: Dict[int, int] = {
    14: 64,
    16: 56,
    18: 49,
}

# Límites conservadores de caracteres por línea para 2 columnas legibles en A4 vertical
LIMITE_CHARS_2COL_POR_PT: Dict[int, int] = {
    14: 38,
    16: 33,
    18: 29,
}


@dataclass
class ElementoImpresion:
    """
    Unidad musical indivisible dentro de una estrofa impresa.
    Tipos:
      - 'seccion': encabezado de sección ([Intro], [Coro], Estrofa 1:)
      - 'par': línea de acordes acoplada inseparablemente a su línea de letra
      - 'acordes_solo': progresión o línea instrumental de acordes sin letra debajo
      - 'embebida': línea con acordes entre corchetes ([G]Palabra)
      - 'tablatura': línea de tablatura
      - 'letra_sola': verso de letra sin línea de acordes superior
    """
    tipo: str
    html_primario: str
    html_secundario: str = ''
    num_lineas: int = 1
    longitudes_lineas: List[int] = field(default_factory=list)


@dataclass
class EstrofaImpresion:
    """
    Agrupación de líneas musicales separadas por líneas en blanco.
    Mantiene la cohesión de cada estrofa para evitar cortes incómodos.
    """
    elementos: List[ElementoImpresion] = field(default_factory=list)
    num_lineas: int = 0
    es_larga: bool = False


def construir_bloques_impresion(
    contenido: str,
    semitonos: int = 0,
    notacion: str = 'original',
    tonalidad: Optional[str] = None
) -> Tuple[List[EstrofaImpresion], int, int]:
    """
    Analiza el contenido musical con `parse_cancion` y lo agrupa en estrofas
    y pares indivisibles (acordes + letra), preservando la alineación exacta.
    Retorna: (lista_estrofas, total_lineas_no_vacias, max_chars_linea).
    """
    semitonos_val = max(-6, min(6, int(semitonos or 0)))
    usar_bemoles = determinar_preferencia_alteraciones(contenido or '', tonalidad, semitonos_val)
    lineas: List[LineaMusical] = parse_cancion(contenido or '')

    # Agrupar líneas en bloques separados por líneas vacías
    grupos_raw: List[List[LineaMusical]] = []
    actual: List[LineaMusical] = []
    for l in lineas:
        if l.tipo == 'vacia':
            if actual:
                grupos_raw.append(actual)
                actual = []
        else:
            actual.append(l)
    if actual:
        grupos_raw.append(actual)

    estrofas: List[EstrofaImpresion] = []
    total_lineas = 0
    max_chars = 0

    for grupo in grupos_raw:
        elementos: List[ElementoImpresion] = []
        i = 0
        n = len(grupo)
        lineas_en_estrofa = 0

        while i < n:
            lm = grupo[i]
            texto_sin_trailing = lm.texto_original.rstrip()
            if len(texto_sin_trailing) > max_chars:
                max_chars = len(texto_sin_trailing)

            html_l1 = mark_safe(render_linea_html(
                linea=lm,
                semitonos=semitonos_val,
                usar_bemoles=usar_bemoles,
                notacion=notacion,
                incluir_metadata=False,
                modo_edicion=False,
                linea_idx=total_lineas,
            ))

            # Acoplar línea de acordes con su línea de letra inmediatamente siguiente
            if lm.tipo == 'acordes' and (i + 1) < n and grupo[i + 1].tipo == 'letra':
                lm_letra = grupo[i + 1]
                texto_l2 = lm_letra.texto_original.rstrip()
                if len(texto_l2) > max_chars:
                    max_chars = len(texto_l2)

                html_l2 = mark_safe(render_linea_html(
                    linea=lm_letra,
                    semitonos=semitonos_val,
                    usar_bemoles=usar_bemoles,
                    notacion=notacion,
                    incluir_metadata=False,
                    modo_edicion=False,
                    linea_idx=total_lineas + 1,
                ))
                elementos.append(ElementoImpresion(
                    tipo='par',
                    html_primario=html_l1,
                    html_secundario=html_l2,
                    num_lineas=2,
                    longitudes_lineas=[len(texto_sin_trailing), len(texto_l2)]
                ))
                lineas_en_estrofa += 2
                total_lineas += 2
                i += 2
                continue

            if lm.tipo == 'seccion':
                tipo_el = 'seccion'
            elif lm.tipo == 'acordes':
                tipo_el = 'acordes_solo'
            elif lm.tipo == 'embebida':
                tipo_el = 'embebida'
            elif lm.tipo == 'tablatura':
                tipo_el = 'tablatura'
            else:
                tipo_el = 'letra_sola'

            elementos.append(ElementoImpresion(
                tipo=tipo_el,
                html_primario=html_l1,
                num_lineas=1,
                longitudes_lineas=[len(texto_sin_trailing)]
            ))
            lineas_en_estrofa += 1
            total_lineas += 1
            i += 1

        estrofas.append(EstrofaImpresion(
            elementos=elementos,
            num_lineas=lineas_en_estrofa,
            es_larga=(lineas_en_estrofa > 18)
        ))

    return estrofas, total_lineas, max_chars


def obtener_figuras_impresion(
    cancion,
    semitonos: int = 0,
    notacion: str = 'original'
) -> Tuple[List[Dict[str, Any]], List[str]]:
    """
    Construye la lista deduplicada de figuras SVG listas para impresión (alto
    contraste negro sobre blanco), respetando exactamente el orden de prioridad:
      1. Figura personalizada de la canción (solo en tonalidad original, semitonos == 0).
      2. Figura del catálogo general de Fogata.
      3. Si ninguna existe, NO inventa digitación y registra el nombre en `sin_figura`.
    """
    semitonos_val = max(-6, min(6, int(semitonos or 0)))
    usar_bemoles = determinar_preferencia_alteraciones(
        getattr(cancion, 'contenido', '') or '',
        getattr(cancion, 'tonalidad', None),
        semitonos_val
    )

    acordes = extraer_acordes_con_figuras(
        cancion,
        semitonos=semitonos_val,
        notacion=notacion
    )

    # Mapa de figuras personalizadas de la canción (solo si semitonos == 0)
    figuras_custom_map = {}
    if getattr(cancion, 'pk', None) and semitonos_val == 0:
        for fig in cancion.figuras_personalizadas.all():
            figuras_custom_map[(fig.pitch_raiz, fig.modificador, fig.bajo_pitch)] = fig

    figuras_listas: List[Dict[str, Any]] = []
    sin_figura: List[str] = []

    for ac in acordes:
        root = int(ac['root'])
        mod_norm = ac['mod_norm']
        bass_val = ac['bass']
        bajo_pitch = int(bass_val) if bass_val != '' and bass_val is not None else None
        bass_db = bajo_pitch if bajo_pitch is not None else -1
        notac_eff = ac['notacion']
        nombre = ac['nombre']

        digitacion = None
        es_personalizada = False

        if semitonos_val == 0 and (root, mod_norm, bass_db) in figuras_custom_map:
            digitacion = figuras_custom_map[(root, mod_norm, bass_db)].a_digitacion()
            es_personalizada = True
        else:
            digitacion = buscar_digitacion(root, mod_norm, bajo_pitch)

        if digitacion is None:
            sin_figura.append(nombre)
            continue

        svg = generar_svg_acorde(
            digitacion=digitacion,
            nombre_mostrar=nombre,
            ancho=106,
            alto=130,
            notacion=notac_eff,
            usar_bemoles=usar_bemoles,
            tema='impresion'
        )
        figuras_listas.append({
            'nombre': nombre,
            'svg': svg,
            'es_personalizada': es_personalizada,
        })

    return figuras_listas, sin_figura


def calcular_distribucion_impresion(
    estrofas: List[EstrofaImpresion],
    total_lineas: int,
    max_chars: int,
    tamano_pt: int,
    distribucion_solicitada: str,
    incluir_figuras: bool,
    num_figuras: int
) -> Dict[str, Any]:
    """
    Calcula la distribución recomendada (1 o 2 columnas, espaciado normal o compacto)
    y una estimación honesta de páginas A4 sin recortar contenido ni bajar de 14 pt.
    Prioriza siempre la legibilidad antes que el ahorro de papel.
    """
    # Altura útil aproximada por página A4 (297mm - 22mm márgenes = 275mm ≈ 778pt)
    altura_pagina_pt = 770.0
    altura_encabezado_pt = 54.0

    # Altura estimada del bloque de figuras (6 diagramas por fila en A4 vertical)
    altura_figuras_pt = 0.0
    if incluir_figuras and num_figuras > 0:
        filas_fig = math.ceil(num_figuras / 6.0)
        altura_figuras_pt = 22.0 + (filas_fig * 96.0)

    num_estrofas = len(estrofas)
    limite_1col = LIMITE_CHARS_1COL_POR_PT.get(tamano_pt, 56)
    limite_2col = LIMITE_CHARS_2COL_POR_PT.get(tamano_pt, 33)

    def contar_lineas_visuales(columnas: int) -> int:
        cap = limite_2col if columnas == 2 else limite_1col
        total_vis = 0
        for est in estrofas:
            for el in est.elementos:
                if el.longitudes_lineas:
                    for largo in el.longitudes_lineas:
                        total_vis += max(1, int(math.ceil(max(1, largo) / float(cap))))
                else:
                    total_vis += el.num_lineas
        return total_vis or total_lineas

    def estimar_altura_cuerpo(compacto: bool, columnas: int) -> float:
        factor_linea = 1.24 if compacto else 1.38
        gap_estrofa = (0.55 if compacto else 0.90) * tamano_pt
        lineas_vis = contar_lineas_visuales(columnas)
        altura_lineal = (lineas_vis * tamano_pt * factor_linea) + (max(0, num_estrofas - 1) * gap_estrofa)
        if columnas == 2:
            # Factor 1.08 por balance imperfecto de cortes entre estrofas en 2 columnas
            return (altura_lineal / 2.0) * 1.08
        return altura_lineal

    def calcular_paginas(compacto: bool, columnas: int) -> int:
        altura_total = altura_encabezado_pt + altura_figuras_pt + estimar_altura_cuerpo(compacto, columnas)
        return max(1, int(math.ceil(altura_total / altura_pagina_pt)))

    lineas_aptas_2col = (max_chars <= limite_2col)

    espaciado_compacto = False
    columnas_efectivas = 1
    motivo_auto = ''

    if distribucion_solicitada == '1col':
        columnas_efectivas = 1
        pags_normal = calcular_paginas(compacto=False, columnas=1)
        if pags_normal > 2:
            espaciado_compacto = True
        motivo_auto = 'Una columna (seleccionada manualmente)'
    elif distribucion_solicitada == '2col':
        columnas_efectivas = 2
        pags_normal = calcular_paginas(compacto=False, columnas=2)
        if pags_normal > 2:
            espaciado_compacto = True
        motivo_auto = 'Dos columnas (seleccionadas manualmente)'
    else:
        # Distribución automática:
        # 1. Canción corta (entra en 1 página con 1 columna y espaciado cómodo)
        if calcular_paginas(compacto=False, columnas=1) == 1:
            columnas_efectivas = 1
            espaciado_compacto = False
            motivo_auto = 'Automática: 1 columna en 1 página (lectura cómoda)'
        # 2. Canción mediana (entra en <= 2 páginas con 1 columna)
        elif calcular_paginas(compacto=False, columnas=1) <= 2:
            columnas_efectivas = 1
            espaciado_compacto = False
            motivo_auto = 'Automática: 1 columna en ~2 páginas (máxima legibilidad)'
        elif calcular_paginas(compacto=True, columnas=1) <= 2:
            columnas_efectivas = 1
            espaciado_compacto = True
            motivo_auto = 'Automática: 1 columna con interlineado compacto (~2 páginas)'
        # 3. Canción extensa (> 2 páginas en 1 columna): usar 2 columnas solo si las líneas son legibles
        elif lineas_aptas_2col:
            columnas_efectivas = 2
            espaciado_compacto = (calcular_paginas(compacto=False, columnas=2) > 2)
            motivo_auto = 'Automática: 2 columnas para aprovechar el papel sin reducir la letra'
        else:
            # Privilegiar legibilidad primero si las líneas son demasiado largas para 2 columnas
            columnas_efectivas = 1
            espaciado_compacto = True
            motivo_auto = 'Automática: 1 columna (se priorizó legibilidad por longitud de líneas)'

    paginas_estimadas = calcular_paginas(compacto=espaciado_compacto, columnas=columnas_efectivas)

    advertencia_paginas = ''
    if paginas_estimadas > 2:
        sugerencias = []
        if tamano_pt > 14:
            sugerencias.append('usar tamaño Normal (14 pt)')
        if columnas_efectivas == 1 and lineas_aptas_2col:
            sugerencias.append('probar Dos columnas')
        if incluir_figuras and num_figuras > 0:
            sugerencias.append('desactivar las figuras de acordes')
        cola_sug = (
            f" Puedes {' o '.join(sugerencias)}, o imprimirla igualmente en más páginas."
            if sugerencias
            else " Puedes imprimirla igualmente en más páginas sin perder legibilidad."
        )
        advertencia_paginas = (
            f"Estimación aproximada: ~{paginas_estimadas} páginas A4. "
            f"No reducimos la letra por debajo de 14 pt para proteger la lectura en atril.{cola_sug}"
        )

    advertencia_lineas_largas = ''
    if columnas_efectivas == 2 and not lineas_aptas_2col:
        advertencia_lineas_largas = (
            "Algunas líneas de esta canción son largas para dos columnas con este tamaño de letra. "
            "Revisa la vista previa de tu impresora o cambia a 1 columna / tamaño Normal (14 pt)."
        )

    return {
        'columnas_efectivas': columnas_efectivas,
        'espaciado_compacto': espaciado_compacto,
        'paginas_estimadas': paginas_estimadas,
        'motivo_auto': motivo_auto,
        'advertencia_paginas': advertencia_paginas,
        'advertencia_lineas_largas': advertencia_lineas_largas,
        'lineas_aptas_2col': lineas_aptas_2col,
    }


def obtener_texto_tonalidad_impresion(
    cancion,
    semitonos: int = 0,
    notacion: str = 'original'
) -> str:
    """
    Retorna el texto claro de tonalidad para el encabezado impreso,
    identificando explícitamente si se trata de una transposición temporal.
    """
    semitonos_val = max(-6, min(6, int(semitonos or 0)))
    tonalidad = (getattr(cancion, 'tonalidad', '') or '').strip()
    signo = f"+{semitonos_val}" if semitonos_val > 0 else f"{semitonos_val}"

    if tonalidad:
        usar_bemoles = determinar_preferencia_alteraciones(
            getattr(cancion, 'contenido', '') or '',
            tonalidad,
            semitonos_val
        )
        t_actual = transponer_tonalidad(
            tonalidad,
            semitonos_val,
            usar_bemoles=usar_bemoles,
            notacion=notacion
        )
        if semitonos_val == 0:
            return f"Tono: {t_actual or tonalidad}"
        return f"Tono: {t_actual or tonalidad} (transpuesta {signo} desde {tonalidad})"

    if semitonos_val != 0:
        return f"Transposición temporal: {signo} semitonos"

    return ""


def preparar_contexto_impresion(
    cancion,
    tamano: str = 'grande',
    distribucion: str = 'auto',
    incluir_figuras: bool = False,
    semitonos: int = 0,
    notacion: str = 'original'
) -> Dict[str, Any]:
    """
    Servicio integral que prepara todo el contexto de la vista de impresión
    sin modificar la canción ni sus figuras personalizadas.
    """
    tamano_key = tamano if tamano in TAMANOS_IMPRESION else 'grande'
    tamano_pt = TAMANOS_IMPRESION[tamano_key]

    dist_key = distribucion if distribucion in DISTRIBUCIONES_VALIDAS else 'auto'
    semitonos_val = max(-6, min(6, int(semitonos or 0)))
    notacion_key = notacion if notacion in ('original', 'american', 'latin') else 'original'

    estrofas, total_lineas, max_chars = construir_bloques_impresion(
        contenido=cancion.contenido,
        semitonos=semitonos_val,
        notacion=notacion_key,
        tonalidad=cancion.tonalidad
    )

    figuras_svg, acordes_sin_figura = obtener_figuras_impresion(
        cancion=cancion,
        semitonos=semitonos_val,
        notacion=notacion_key
    )

    layout = calcular_distribucion_impresion(
        estrofas=estrofas,
        total_lineas=total_lineas,
        max_chars=max_chars,
        tamano_pt=tamano_pt,
        distribucion_solicitada=dist_key,
        incluir_figuras=bool(incluir_figuras),
        num_figuras=len(figuras_svg)
    )

    texto_tono = obtener_texto_tonalidad_impresion(
        cancion=cancion,
        semitonos=semitonos_val,
        notacion=notacion_key
    )

    mostrar_afinacion = bool(
        cancion.afinacion and not es_afinacion_estandar(cancion.afinacion)
    )

    return {
        'cancion': cancion,
        'estrofas': estrofas,
        'total_lineas': total_lineas,
        'max_chars': max_chars,
        'tamano': tamano_key,
        'tamano_pt': tamano_pt,
        'distribucion': dist_key,
        'incluir_figuras': bool(incluir_figuras),
        'figuras_svg': figuras_svg,
        'acordes_sin_figura': acordes_sin_figura,
        'semitonos': semitonos_val,
        'semitonos_mas_uno': min(6, semitonos_val + 1),
        'semitonos_menos_uno': max(-6, semitonos_val - 1),
        'notacion': notacion_key,
        'es_transpuesto': (semitonos_val != 0),
        'texto_tono': texto_tono,
        'mostrar_afinacion': mostrar_afinacion,
        'columnas_efectivas': layout['columnas_efectivas'],
        'espaciado_compacto': layout['espaciado_compacto'],
        'paginas_estimadas': layout['paginas_estimadas'],
        'motivo_auto': layout['motivo_auto'],
        'advertencia_paginas': layout['advertencia_paginas'],
        'advertencia_lineas_largas': layout['advertencia_lineas_largas'],
    }
