import json
from django.shortcuts import render, get_object_or_404, redirect
from django.db.models import Q
from django.contrib import messages
from django.contrib.auth.decorators import login_required
from django.http import JsonResponse, HttpResponseNotAllowed
from django.db import transaction
from django.utils import timezone
from .models import Cancion, FiguraAcordeCancion
from .forms import CancionForm
from .parser import reemplazar_acorde_en_contenido
from apps.gestion.services import registrar_evento
from apps.core.planes import puede_crear_cancion, canciones_utilizadas, limite_canciones, obtener_estado_capacidad


def obtener_parametros_musicales(request):
    """
    Extrae y valida parámetros de transposición (-6 a +6) y notación visual
    para renderizado server-side / fallback sin JavaScript (Criterios 10, 11, 12, 14).
    """
    semitonos_raw = request.GET.get('semitonos', '0').strip()
    try:
        semitonos = int(semitonos_raw)
        if semitonos < -6 or semitonos > 6:
            semitonos = 0
    except (ValueError, TypeError):
        semitonos = 0

    notacion = request.GET.get('notacion', 'original').strip().lower()
    if notacion not in ('original', 'american', 'latin'):
        notacion = 'original'

    return semitonos, notacion


@login_required
def lista(request):
    """
    Listado general de canciones del usuario autenticado.
    Permite búsqueda simple por título o artista dentro de su propia biblioteca.
    """
    query = request.GET.get('q', '').strip()
    canciones = Cancion.objects.filter(propietario=request.user)

    if query:
        canciones = canciones.filter(
            Q(titulo__icontains=query) | Q(artista__icontains=query)
        )

    context = {
        'canciones': canciones,
        'query': query,
        'total': canciones.count(),
        'capacidad': obtener_estado_capacidad(request.user),
    }
    return render(request, 'canciones/lista.html', context)


@login_required
def detalle(request, pk):
    """
    Ficha de detalle de una canción con acceso directo a 'Modo Músico (Tocar)',
    edición, eliminación, edición rápida de acordes y Fogatas en las que participa.
    """
    cancion = get_object_or_404(Cancion, pk=pk, propietario=request.user)
    fogatas_asociadas = cancion.en_fogatas.filter(fogata__propietario=request.user).select_related('fogata')
    context = {
        'cancion': cancion,
        'fogatas_asociadas': fogatas_asociadas,
    }
    return render(request, 'canciones/detalle.html', context)


@login_required
def crear(request):
    """
    Crear una nueva canción en el repertorio del usuario.
    Soporta flujo directo 'Pegar y Tocar' con el botón Guardar y Tocar.
    Protegido por límites comerciales Freemium (Fase 8).
    """
    # 1. Verificación comercial inicial (GET o previo a validación)
    if not puede_crear_cancion(request.user):
        clave_sesion = 'evento_limite_canciones'
        ahora_ts = timezone.now().timestamp()
        ultima_alerta = request.session.get(clave_sesion)
        if not ultima_alerta or (ahora_ts - float(ultima_alerta)) >= 300:
            registrar_evento(
                usuario=request.user,
                tipo_evento='alcanzar_limite_canciones',
                objeto_tipo='cancion',
                metadata={'intentos': 1}
            )
            request.session[clave_sesion] = ahora_ts

        context = {
            'canciones_utilizadas': canciones_utilizadas(request.user),
            'limite_canciones': limite_canciones(request.user),
        }
        return render(request, 'canciones/limite_alcanzado.html', context)

    if request.method == 'POST':
        form = CancionForm(request.POST)
        if form.is_valid():
            with transaction.atomic():
                # Re-validación atómica con bloqueo ante peticiones concurrentes (Criterios 12 y 13)
                if not puede_crear_cancion(request.user, bloquear=True):
                    clave_sesion = 'evento_limite_canciones'
                    ahora_ts = timezone.now().timestamp()
                    ultima_alerta = request.session.get(clave_sesion)
                    if not ultima_alerta or (ahora_ts - float(ultima_alerta)) >= 300:
                        registrar_evento(
                            usuario=request.user,
                            tipo_evento='alcanzar_limite_canciones',
                            objeto_tipo='cancion',
                            metadata={'intentos': 1}
                        )
                        request.session[clave_sesion] = ahora_ts
                    context = {
                        'canciones_utilizadas': canciones_utilizadas(request.user),
                        'limite_canciones': limite_canciones(request.user),
                    }
                    return render(request, 'canciones/limite_alcanzado.html', context)

                cancion = form.save(commit=False)
                cancion.propietario = request.user
                cancion.save()

            registrar_evento(
                usuario=request.user,
                tipo_evento='crear_cancion',
                objeto_tipo='cancion',
                objeto_id=cancion.pk
            )
            if request.POST.get('accion_guardar') == 'tocar':
                return redirect('canciones:tocar', pk=cancion.pk)
            return redirect('canciones:detalle', pk=cancion.pk)
    else:
        form = CancionForm()

    context = {
        'form': form,
        'accion': 'Nueva Canción',
    }
    return render(request, 'canciones/crear_editar.html', context)


@login_required
def editar(request, pk):
    """
    Editar los metadatos o el contenido íntegro de la canción del usuario.
    """
    cancion = get_object_or_404(Cancion, pk=pk, propietario=request.user)
    if request.method == 'POST':
        form = CancionForm(request.POST, instance=cancion)
        if form.is_valid():
            cancion = form.save()
            registrar_evento(
                usuario=request.user,
                tipo_evento='editar_cancion',
                objeto_tipo='cancion',
                objeto_id=cancion.pk
            )
            if request.POST.get('accion_guardar') == 'tocar':
                return redirect('canciones:tocar', pk=cancion.pk)
            return redirect('canciones:detalle', pk=cancion.pk)
    else:
        form = CancionForm(instance=cancion)

    context = {
        'form': form,
        'cancion': cancion,
        'accion': 'Editar Canción',
    }
    return render(request, 'canciones/crear_editar.html', context)


@login_required
def eliminar(request, pk):
    """
    Confirmación y eliminación de canción propia.
    """
    cancion = get_object_or_404(Cancion, pk=pk, propietario=request.user)
    if request.method == 'POST':
        cancion.delete()
        return redirect('canciones:lista')

    context = {
        'cancion': cancion,
    }
    return render(request, 'canciones/eliminar.html', context)


@login_required
def tocar(request, pk):
    """
    Modo Músico / Pantalla de Atril para canción propia.
    Debounce de 5 minutos por canción en la sesión para evitar spam por refresh (Criterio 9).
    """
    cancion = get_object_or_404(Cancion, pk=pk, propietario=request.user)
    semitonos, notacion = obtener_parametros_musicales(request)

    clave_sesion = f'ultima_apertura_cancion_{cancion.pk}'
    ultima_apertura = request.session.get(clave_sesion)
    ahora_ts = timezone.now().timestamp()
    if not ultima_apertura or (ahora_ts - float(ultima_apertura)) >= 300:
        registrar_evento(
            usuario=request.user,
            tipo_evento='tocar_cancion',
            objeto_tipo='cancion',
            objeto_id=cancion.pk,
            metadata={'origen': 'directo'}
        )
        request.session[clave_sesion] = ahora_ts

    context = {
        'cancion': cancion,
        'modo_musico': True,
        'semitonos': semitonos,
        'notacion': notacion,
        'semitonos_mas_uno': min(6, semitonos + 1),
        'semitonos_menos_uno': max(-6, semitonos - 1),
    }
    return render(request, 'canciones/tocar.html', context)


@login_required
def imprimir(request, pk):
    """
    Vista de preparación e impresión de una canción para atril físico (A4).
    Exclusiva para el propietario autenticado de la canción (disponible en
    Fogata Gratis y Pro). No modifica la canción ni sus figuras personalizadas.
    """
    from .impresion import preparar_contexto_impresion

    cancion = get_object_or_404(Cancion, pk=pk, propietario=request.user)
    semitonos, notacion = obtener_parametros_musicales(request)

    tamano = request.GET.get('tamano', 'grande').strip().lower()
    distribucion = request.GET.get('distribucion', 'auto').strip().lower()
    figuras_raw = request.GET.get('figuras', '0').strip().lower()
    incluir_figuras = figuras_raw in ('1', 'true', 'si', 'on')

    context = preparar_contexto_impresion(
        cancion=cancion,
        tamano=tamano,
        distribucion=distribucion,
        incluir_figuras=incluir_figuras,
        semitonos=semitonos,
        notacion=notacion,
    )
    context['modo_musico'] = True
    response = render(request, 'canciones/imprimir.html', context)
    response['Cache-Control'] = 'no-store, private'
    return response


@login_required
def editar_acordes(request, pk):
    """
    Ficha de Canción -> Editar Acordes propia (Criterios 2, 3, 4, 5).
    """
    cancion = get_object_or_404(Cancion, pk=pk, propietario=request.user)
    context = {
        'cancion': cancion,
        'modo_edicion': True,
    }
    return render(request, 'canciones/editar_acordes.html', context)


@login_required
def guardar_edicion_acorde(request, pk):
    """
    Endpoint para guardar la corrección rápida de un acorde (Requisitos 2, 3, 4, 5).
    """
    cancion = get_object_or_404(Cancion, pk=pk, propietario=request.user)
    if request.method != 'POST':
        return redirect('canciones:editar_acordes', pk=cancion.pk)

    is_ajax = request.headers.get('x-requested-with') == 'XMLHttpRequest' or 'application/json' in request.headers.get('Accept', '')

    try:
        num_linea = int(request.POST.get('num_linea', -1))
        col_inicio = int(request.POST.get('col_inicio', -1))
        col_fin = int(request.POST.get('col_fin', -1))
    except (ValueError, TypeError):
        error_msg = "Parámetros de posición inválidos."
        if is_ajax:
            return JsonResponse({'ok': False, 'error': error_msg}, status=400)
        messages.error(request, error_msg)
        return redirect('canciones:editar_acordes', pk=cancion.pk)

    texto_original = request.POST.get('texto_original', '')
    nuevo_acorde = request.POST.get('nuevo_acorde', '').strip()
    modo = request.POST.get('modo', 'uno')

    exito, nuevo_contenido, error_msg = reemplazar_acorde_en_contenido(
        contenido=cancion.contenido,
        num_linea=num_linea,
        col_inicio=col_inicio,
        col_fin=col_fin,
        texto_original=texto_original,
        nuevo_acorde=nuevo_acorde,
        modo=modo
    )

    if not exito:
        if is_ajax:
            return JsonResponse({'ok': False, 'error': error_msg}, status=400)
        messages.error(request, error_msg)
        return redirect('canciones:editar_acordes', pk=cancion.pk)

    cancion.contenido = nuevo_contenido
    cancion.save(update_fields=['contenido', 'updated_at'])
    registrar_evento(
        usuario=request.user,
        tipo_evento='editar_cancion',
        objeto_tipo='cancion',
        objeto_id=cancion.pk
    )

    if modo == 'todos':
        msg = f"Se actualizaron todas las apariciones de «{texto_original}» por «{nuevo_acorde}»."
    else:
        msg = f"Se actualizó el acorde «{texto_original}» por «{nuevo_acorde}»."

    if is_ajax:
        return JsonResponse({
            'ok': True,
            'mensaje': msg,
            'nuevo_acorde': nuevo_acorde,
            'modo': modo
        })

    messages.success(request, msg)
    return redirect('canciones:editar_acordes', pk=cancion.pk)


def _obtener_usar_bemoles_cancion(cancion):
    tonalidad = cancion.tonalidad if cancion else None
    if tonalidad:
        t_clean = tonalidad.strip().upper()
        if 'B' in t_clean or '♭' in t_clean:
            return True
    return False


def _parsear_payload_figura(request):
    """
    Extrae el diccionario de parámetros desde un POST JSON o form-urlencoded.
    Retorna (data_dict, es_ajax, error_msg).
    """
    is_ajax = (
        request.headers.get('x-requested-with') == 'XMLHttpRequest'
        or 'application/json' in request.headers.get('Accept', '')
        or 'application/json' in (request.content_type or '')
    )
    if 'application/json' in (request.content_type or ''):
        try:
            body = request.body.decode('utf-8') if request.body else '{}'
            data = json.loads(body)
            if not isinstance(data, dict):
                return None, is_ajax, "Formato de solicitud inválido."
            return data, True, ""
        except (ValueError, UnicodeDecodeError):
            return None, True, "No se pudo interpretar el cuerpo JSON enviado."

    # Fallback para POST clásico de formulario HTML
    data = {
        'root': request.POST.get('root', ''),
        'mod': request.POST.get('mod', ''),
        'bass': request.POST.get('bass', ''),
        'notacion': request.POST.get('notacion', 'american'),
        'base_fret': request.POST.get('base_fret', '1'),
        'trastes': request.POST.get('trastes', ''),
        'dedos': request.POST.get('dedos', ''),
        'cejilla': request.POST.get('cejilla', ''),
        'nuevo_nombre_acorde': request.POST.get('nuevo_nombre_acorde', ''),
        'return_url': request.POST.get('return_url', ''),
    }
    return data, is_ajax, ""


def _parsear_identificador_acorde(data):
    """
    Valida y normaliza (root, mod_norm, bajo_pitch, bass_db, notacion).
    Retorna (ok, tupla_valores, mensaje_error).
    """
    from .diagramas import validar_modificador_acorde, normalizar_modificador

    root_raw = data.get('root', '')
    if isinstance(root_raw, bool):
        return False, None, "Nota raíz inválida."
    try:
        root = int(str(root_raw).strip())
        if root < 0 or root > 11:
            raise ValueError()
    except (ValueError, TypeError):
        return False, None, "Nota raíz inválida (debe ser un número entre 0 y 11)."

    mod_raw = data.get('mod', '')
    if mod_raw is None:
        mod_raw = ''
    if not isinstance(mod_raw, str):
        return False, None, "Modificador musical inválido."
    mod = mod_raw.strip()
    if not validar_modificador_acorde(mod):
        return False, None, "Modificador musical no reconocido."
    mod_norm = normalizar_modificador(mod)

    bass_raw = data.get('bass', None)
    bajo_pitch = None
    if bass_raw is not None and str(bass_raw).strip() != '' and str(bass_raw).strip() != '-1':
        if isinstance(bass_raw, bool):
            return False, None, "Nota de bajo inválida."
        try:
            bajo_pitch = int(str(bass_raw).strip())
            if bajo_pitch < 0 or bajo_pitch > 11:
                raise ValueError()
        except (ValueError, TypeError):
            return False, None, "Nota de bajo inválida (debe estar entre 0 y 11)."

    bass_db = bajo_pitch if bajo_pitch is not None else -1

    notacion = str(data.get('notacion', 'american') or 'american').strip().lower()
    if notacion not in ('american', 'latin'):
        notacion = 'american'

    return True, (root, mod_norm, bajo_pitch, bass_db, notacion), ""


@login_required
def guardar_figura_acorde(request, pk):
    """
    Crea o actualiza la figura personalizada de un acorde exclusivamente para
    la canción indicada del usuario autenticado (propietario estricto).
    """
    if request.method != 'POST':
        return HttpResponseNotAllowed(['POST'])

    cancion = get_object_or_404(Cancion, pk=pk, propietario=request.user)
    from .diagramas import (
        validar_datos_figura,
        obtener_info_diagrama,
        normalizar_modificador,
        identificar_acorde_desde_trastes,
    )
    from .parser import (
        validar_token_acorde,
        obtener_pitch_class,
        renombrar_acorde_por_clave,
    )

    data, is_ajax, parse_err = _parsear_payload_figura(request)
    if parse_err:
        if is_ajax:
            return JsonResponse({'ok': False, 'error': parse_err}, status=400)
        messages.error(request, parse_err)
        return redirect('canciones:detalle', pk=cancion.pk)

    ok_id, id_vals, id_err = _parsear_identificador_acorde(data)
    if not ok_id:
        if is_ajax:
            return JsonResponse({'ok': False, 'error': id_err}, status=400)
        messages.error(request, id_err)
        return redirect('canciones:detalle', pk=cancion.pk)

    root, mod_norm, bajo_pitch, bass_db, notacion = id_vals

    # Decodificar campos de figura (acepta listas JSON nativas o cadenas JSON en POST de formulario)
    trastes_raw = data.get('trastes')
    base_fret_raw = data.get('base_fret', 1)
    dedos_raw = data.get('dedos', None)
    cejilla_raw = data.get('cejilla', None)

    try:
        if isinstance(trastes_raw, str):
            trastes_raw = json.loads(trastes_raw) if trastes_raw.strip() else None
        if isinstance(base_fret_raw, str):
            base_fret_raw = int(base_fret_raw.strip()) if base_fret_raw.strip() else 1
        if isinstance(dedos_raw, str):
            dedos_raw = json.loads(dedos_raw) if dedos_raw.strip() else None
        if isinstance(cejilla_raw, str):
            cejilla_raw = json.loads(cejilla_raw) if cejilla_raw.strip() else None
    except (ValueError, TypeError):
        err_msg = "Los datos de trastes o posiciones no tienen un formato válido."
        if is_ajax:
            return JsonResponse({'ok': False, 'error': err_msg}, status=400)
        messages.error(request, err_msg)
        return redirect('canciones:detalle', pk=cancion.pk)

    valido, digitacion, val_err = validar_datos_figura(
        trastes=trastes_raw,
        base_fret=base_fret_raw,
        dedos=dedos_raw,
        cejilla=cejilla_raw
    )
    if not valido or digitacion is None:
        if is_ajax:
            return JsonResponse({'ok': False, 'error': val_err}, status=400)
        messages.error(request, val_err)
        return redirect('canciones:detalle', pk=cancion.pk)

    # Opción explícita de renombrar el acorde en esta canción
    nuevo_nombre_raw = data.get('nuevo_nombre_acorde', '')
    nuevo_nombre = nuevo_nombre_raw.strip() if isinstance(nuevo_nombre_raw, str) else ''

    target_root = root
    target_mod_norm = mod_norm
    target_bajo_pitch = bajo_pitch
    target_bass_db = bass_db
    renombrado = False
    reemplazos = 0

    if nuevo_nombre:
        val_nuevo = validar_token_acorde(nuevo_nombre)
        if not val_nuevo:
            err_nom = f"«{nuevo_nombre}» no es un nombre de acorde válido."
            if is_ajax:
                return JsonResponse({'ok': False, 'error': err_nom}, status=400)
            messages.error(request, err_nom)
            return redirect('canciones:detalle', pk=cancion.pk)

        n_raiz, n_acc, n_mod, n_bajo = val_nuevo
        n_root = obtener_pitch_class(n_raiz, n_acc)
        if n_root is None:
            err_nom = f"«{nuevo_nombre}» no es un nombre de acorde válido."
            if is_ajax:
                return JsonResponse({'ok': False, 'error': err_nom}, status=400)
            messages.error(request, err_nom)
            return redirect('canciones:detalle', pk=cancion.pk)

        n_mod_norm = normalizar_modificador(n_mod)
        n_bajo_pitch = None
        if n_bajo:
            vb = validar_token_acorde(n_bajo)
            if vb:
                n_bajo_pitch = obtener_pitch_class(vb[0], vb[1])
        n_bass_db = n_bajo_pitch if n_bajo_pitch is not None else -1

        target_root = n_root
        target_mod_norm = n_mod_norm
        target_bajo_pitch = n_bajo_pitch
        target_bass_db = n_bass_db

        # Alinear la notación de respuesta con el nuevo nombre elegido
        if n_raiz.capitalize() in ('Do', 'Re', 'Mi', 'Fa', 'Sol', 'La', 'Si'):
            notacion = 'latin'
        else:
            notacion = 'american'

    with transaction.atomic():
        if nuevo_nombre:
            ok_ren, nuevo_contenido, num_reemp, err_ren = renombrar_acorde_por_clave(
                contenido=cancion.contenido,
                pitch_raiz_objetivo=root,
                mod_norm_objetivo=mod_norm,
                bajo_pitch_objetivo=bass_db,
                nuevo_acorde=nuevo_nombre
            )
            if not ok_ren:
                if is_ajax:
                    return JsonResponse({'ok': False, 'error': err_ren}, status=400)
                messages.error(request, err_ren)
                return redirect('canciones:detalle', pk=cancion.pk)

            if num_reemp > 0:
                cancion.contenido = nuevo_contenido
                cancion.save(update_fields=['contenido', 'updated_at'])
                renombrado = True
                reemplazos = num_reemp

            if (target_root, target_mod_norm, target_bass_db) != (root, mod_norm, bass_db):
                FiguraAcordeCancion.objects.filter(
                    cancion=cancion,
                    pitch_raiz=root,
                    modificador=mod_norm,
                    bajo_pitch=bass_db
                ).delete()

        FiguraAcordeCancion.objects.update_or_create(
            cancion=cancion,
            pitch_raiz=target_root,
            modificador=target_mod_norm,
            bajo_pitch=target_bass_db,
            defaults={
                'base_fret': digitacion.base_fret,
                'trastes': list(digitacion.trastes),
                'dedos': list(digitacion.dedos) if digitacion.dedos else [],
                'cejilla': list(digitacion.cejilla) if digitacion.cejilla else None,
            }
        )

    registrar_evento(
        usuario=request.user,
        tipo_evento='editar_cancion',
        objeto_tipo='cancion',
        objeto_id=cancion.pk
    )

    usar_bemoles = _obtener_usar_bemoles_cancion(cancion)
    info = obtener_info_diagrama(
        pitch_raiz=target_root,
        modificador=target_mod_norm,
        bajo_pitch=target_bajo_pitch,
        notacion=notacion,
        usar_bemoles=usar_bemoles,
        afinacion=cancion.afinacion,
        digitacion_personalizada=digitacion,
        semitonos=0
    )
    sugerencias = identificar_acorde_desde_trastes(
        trastes=list(digitacion.trastes),
        notacion=notacion,
        usar_bemoles=usar_bemoles,
        prefer_root=target_root
    )

    msg_ok = (
        f"Acorde renombrado a {nuevo_nombre} y figura guardada para esta canción."
        if renombrado
        else "Figura guardada para esta canción."
    )

    if is_ajax:
        return JsonResponse({
            'ok': True,
            'disponible': info['disponible'],
            'nombre': info['nombre'],
            'svg': info['svg'],
            'mensaje': msg_ok,
            'advertencia_afinacion': info['advertencia_afinacion'],
            'es_personalizada': True,
            'tiene_predeterminada': info['tiene_predeterminada'],
            'es_transpuesto': False,
            'puede_editar': True,
            'renombrado': renombrado,
            'reemplazos': reemplazos,
            'nombre_nuevo': nuevo_nombre if renombrado else info['nombre'],
            'root': target_root,
            'mod': info['mod_normalizado'],
            'bass': target_bajo_pitch,
            'notacion': notacion,
            'digitacion': info['digitacion'],
            'sugerencias': sugerencias,
        })

    messages.success(request, msg_ok)
    return redirect('canciones:detalle', pk=cancion.pk)


@login_required
def restaurar_figura_acorde(request, pk):
    """
    Elimina la figura personalizada de un acorde dentro de la canción indicada,
    restaurando la figura general de Fogata sin alterar la letra ni los acordes
    de la canción ni otras canciones.
    """
    if request.method != 'POST':
        return HttpResponseNotAllowed(['POST'])

    cancion = get_object_or_404(Cancion, pk=pk, propietario=request.user)
    from .diagramas import obtener_info_diagrama

    data, is_ajax, parse_err = _parsear_payload_figura(request)
    if parse_err:
        if is_ajax:
            return JsonResponse({'ok': False, 'error': parse_err}, status=400)
        messages.error(request, parse_err)
        return redirect('canciones:detalle', pk=cancion.pk)

    ok_id, id_vals, id_err = _parsear_identificador_acorde(data)
    if not ok_id:
        if is_ajax:
            return JsonResponse({'ok': False, 'error': id_err}, status=400)
        messages.error(request, id_err)
        return redirect('canciones:detalle', pk=cancion.pk)

    root, mod_norm, bajo_pitch, bass_db, notacion = id_vals

    FiguraAcordeCancion.objects.filter(
        cancion=cancion,
        pitch_raiz=root,
        modificador=mod_norm,
        bajo_pitch=bass_db
    ).delete()

    registrar_evento(
        usuario=request.user,
        tipo_evento='editar_cancion',
        objeto_tipo='cancion',
        objeto_id=cancion.pk
    )

    usar_bemoles = _obtener_usar_bemoles_cancion(cancion)
    info = obtener_info_diagrama(
        pitch_raiz=root,
        modificador=mod_norm,
        bajo_pitch=bajo_pitch,
        notacion=notacion,
        usar_bemoles=usar_bemoles,
        afinacion=cancion.afinacion,
        digitacion_personalizada=None,
        semitonos=0
    )

    if is_ajax:
        return JsonResponse({
            'ok': True,
            'disponible': info['disponible'],
            'nombre': info['nombre'],
            'svg': info['svg'],
            'mensaje': info['mensaje'] if not info['disponible'] else "Se restauró la figura general de Fogata.",
            'advertencia_afinacion': info['advertencia_afinacion'],
            'es_personalizada': False,
            'tiene_predeterminada': info['tiene_predeterminada'],
            'es_transpuesto': False,
            'puede_editar': True,
            'root': root,
            'mod': info['mod_normalizado'],
            'bass': bajo_pitch,
            'notacion': notacion,
            'digitacion': info['digitacion'],
        })

    messages.success(request, f"Se restauró la figura predeterminada de {info['nombre']}.")
    return redirect('canciones:detalle', pk=cancion.pk)


def ver_diagrama(request):
    """
    Endpoint canónico para consulta de diagramas de acordes (Criterios 6, 7, 15, 16, 17).
    Orden de prioridad en tono original (semitonos == 0):
      1. Figura personalizada de esa canción (si existe y el usuario está autorizado
         como propietario o invitado de una sesión compartida vigente).
      2. Figura del catálogo general de Fogata.
      3. Si ninguna existe, ofrece al propietario la opción de crearla.
    En transposición temporal (semitonos != 0), usa la figura estándar del acorde
    resultante sin aplicar figuras personalizadas de otra tonalidad.
    """
    import re
    from django.http import HttpResponseBadRequest
    from .diagramas import (
        obtener_info_diagrama,
        validar_modificador_acorde,
        normalizar_modificador,
    )

    root_raw = request.GET.get('root', '').strip()
    try:
        root = int(root_raw)
        if root < 0 or root > 11:
            raise ValueError()
    except (ValueError, TypeError):
        return HttpResponseBadRequest("Parámetro 'root' inválido (debe ser un entero entre 0 y 11).")

    mod = request.GET.get('mod', '').strip()
    if not validar_modificador_acorde(mod):
        return HttpResponseBadRequest("Modificador musical no reconocido.")

    bass_raw = request.GET.get('bass', '').strip()
    bajo_pitch = None
    if bass_raw:
        try:
            bajo_pitch = int(bass_raw)
            if bajo_pitch < 0 or bajo_pitch > 11:
                raise ValueError()
        except (ValueError, TypeError):
            return HttpResponseBadRequest("Parámetro 'bass' inválido (debe ser un entero entre 0 y 11).")

    notacion = request.GET.get('notacion', 'american').strip().lower()
    if notacion not in ('american', 'latin'):
        notacion = 'american'

    # Parámetros contextuales para retorno seguro (Criterios 15, 16, 17)
    cancion_id = request.GET.get('cancion_id', '').strip()
    fogata_id = request.GET.get('fogata_id', '').strip()
    pos = request.GET.get('pos', '').strip()
    share_token = request.GET.get('token', '').strip()
    semitonos_raw = request.GET.get('semitonos', '0').strip()
    try:
        semitonos = int(semitonos_raw)
        if semitonos < -6 or semitonos > 6:
            semitonos = 0
    except (ValueError, TypeError):
        semitonos = 0

    anchor_raw = request.GET.get('anchor', '').strip()
    anchor = ''
    if re.match(r'^[a-zA-Z0-9_\-]+$', anchor_raw):
        anchor = anchor_raw

    is_ajax = (
        request.headers.get('x-requested-with') == 'XMLHttpRequest'
        or 'application/json' in request.headers.get('Accept', '')
        or request.GET.get('format') == 'json'
    )

    from apps.fogatas.models import Fogata, FogataCancion, SesionCompartida
    from apps.fogatas.views import aplicar_cabeceras_privacidad, respuesta_sesion_expirada

    cancion = None
    es_propietario = False
    modo_invitado = False
    sesion_compartida = None

    if share_token:
        # Acceso en modo invitado mediante sesión temporal compartida (solo lectura)
        modo_invitado = True
        sesion_compartida = SesionCompartida.objects.select_related('fogata').filter(token=share_token).first()
        if not sesion_compartida or not sesion_compartida.esta_vigente() or not cancion_id.isdigit():
            if is_ajax:
                resp = JsonResponse({'ok': False, 'error': 'Esta sesión compartida ya no está disponible.'}, status=410)
                return aplicar_cabeceras_privacidad(resp)
            return respuesta_sesion_expirada(request)

        item = FogataCancion.objects.select_related('cancion').filter(
            fogata=sesion_compartida.fogata,
            cancion_id=int(cancion_id)
        ).first()
        if not item:
            if is_ajax:
                resp = JsonResponse({'ok': False, 'error': 'Esta sesión compartida ya no está disponible.'}, status=410)
                return aplicar_cabeceras_privacidad(resp)
            return respuesta_sesion_expirada(request)

        cancion = item.cancion
        es_propietario = False
    elif cancion_id.isdigit() and request.user.is_authenticated:
        cancion = Cancion.objects.filter(pk=int(cancion_id), propietario=request.user).first()
        es_propietario = cancion is not None

    fogata = None
    if not modo_invitado and fogata_id.isdigit() and request.user.is_authenticated:
        fogata = Fogata.objects.filter(pk=int(fogata_id), propietario=request.user).first()

    # Resolver figura personalizada SOLO en tono original (semitonos == 0)
    digitacion_personalizada = None
    if cancion is not None and semitonos == 0:
        mod_norm = normalizar_modificador(mod)
        bass_db = bajo_pitch if bajo_pitch is not None else -1
        figura_custom = FiguraAcordeCancion.objects.filter(
            cancion=cancion,
            pitch_raiz=root,
            modificador=mod_norm,
            bajo_pitch=bass_db
        ).first()
        if figura_custom:
            digitacion_personalizada = figura_custom.a_digitacion()

    afinacion = cancion.afinacion if cancion else None
    usar_bemoles = _obtener_usar_bemoles_cancion(cancion)

    info = obtener_info_diagrama(
        pitch_raiz=root,
        modificador=mod,
        bajo_pitch=bajo_pitch,
        notacion=notacion,
        usar_bemoles=usar_bemoles,
        afinacion=afinacion,
        digitacion_personalizada=digitacion_personalizada,
        semitonos=semitonos
    )

    puede_editar = bool(es_propietario and not modo_invitado and semitonos == 0)

    # Respuesta JSON para peticiones AJAX / XHR desde el cliente (Criterio 8)
    if is_ajax:
        resp = JsonResponse({
            'ok': True,
            'disponible': info['disponible'],
            'nombre': info['nombre'],
            'svg': info['svg'],
            'mensaje': info['mensaje'],
            'advertencia_afinacion': info['advertencia_afinacion'],
            'es_personalizada': info['es_personalizada'],
            'tiene_predeterminada': info['tiene_predeterminada'],
            'es_transpuesto': info['es_transpuesto'],
            'puede_editar': puede_editar,
            'root': root,
            'mod': info['mod_normalizado'],
            'bass': bajo_pitch,
            'notacion': notacion,
            'digitacion': info['digitacion'],
        })
        if modo_invitado:
            return aplicar_cabeceras_privacidad(resp)
        return resp

    # Construcción de URL de retorno segura sin redirecciones abiertas (Criterio 16 y 17)
    from django.urls import reverse
    if modo_invitado and sesion_compartida and cancion:
        return_url = reverse('sesion_compartida_cancion_publica', args=[sesion_compartida.token, cancion.pk])
    elif fogata and pos.isdigit():
        return_url = reverse('fogatas:tocar_sesion', args=[fogata.pk]) + f"?pos={pos}&semitonos={semitonos}&notacion={notacion}"
    elif cancion:
        return_url = reverse('canciones:tocar', args=[cancion.pk]) + f"?semitonos={semitonos}&notacion={notacion}"
    else:
        return_url = reverse('canciones:lista')

    if anchor and not modo_invitado:
        return_url += f"#{anchor}"

    context = {
        'info': info,
        'cancion': cancion,
        'return_url': return_url,
        'puede_editar': puede_editar,
        'root': root,
        'mod': info['mod_normalizado'],
        'bajo_pitch': bajo_pitch if bajo_pitch is not None else '',
        'notacion': notacion,
        'semitonos': semitonos,
    }
    resp = render(request, 'canciones/diagrama_detalle.html', context)
    if modo_invitado:
        return aplicar_cabeceras_privacidad(resp)
    return resp


def diagramas_batch(request):
    """
    Retorna la biblioteca completa de 64 digitaciones verificadas en un único
    payload JSON estructurado para precarga atómica en caché offline (Fase 5).
    Incluye variantes en notación americana y latina para cada acorde.
    """
    from apps.canciones.diagramas import (
        BIBLIOTECA_ACORDES,
        pitch_class_a_nota,
        generar_svg_acorde
    )

    items = {}
    for (root, mod, bass), digitacion in BIBLIOTECA_ACORDES.items():
        bass_key = str(bass) if bass is not None else ""
        key = f"{root}|{mod}|{bass_key}"

        nom_am = pitch_class_a_nota(root, notacion='american') + mod
        nom_lat = pitch_class_a_nota(root, notacion='latin') + mod
        if bass is not None:
            nom_am += f"/{pitch_class_a_nota(bass, notacion='american')}"
            nom_lat += f"/{pitch_class_a_nota(bass, notacion='latin')}"

        svg_am = generar_svg_acorde(digitacion, nombre_mostrar=nom_am, notacion='american')
        svg_lat = generar_svg_acorde(digitacion, nombre_mostrar=nom_lat, notacion='latin')

        items[key] = {
            'root': root,
            'mod': mod,
            'bass': bass,
            'nombre_american': nom_am,
            'nombre_latin': nom_lat,
            'svg_american': svg_am,
            'svg_latin': svg_lat
        }

    return JsonResponse({
        'ok': True,
        'total': len(items),
        'diagramas': items
    })


