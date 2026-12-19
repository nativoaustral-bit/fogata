from django.conf import settings
from django.db import models
from django.urls import reverse


class Cancion(models.Model):
    """
    Representa una canción en el repertorio del usuario.
    Almacena el contenido íntegro y sin alteraciones ingresado por el usuario
    (letra con acordes espaciados), garantizando fidelidad espacial absoluta.
    """
    propietario = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        on_delete=models.CASCADE,
        related_name='canciones',
        verbose_name='Propietario',
        db_index=True
    )
    titulo = models.CharField(
        max_length=200,
        verbose_name='Título',
        help_text='Nombre de la canción'
    )
    artista = models.CharField(
        max_length=200,
        blank=True,
        verbose_name='Artista / Banda',
        help_text='Nombre del intérprete o compositor'
    )
    contenido = models.TextField(
        verbose_name='Contenido (Letra + Acordes)',
        help_text='Texto íntegro tal como fue copiado/escrito. Se preservan espacios y saltos de línea.'
    )
    tonalidad = models.CharField(
        max_length=10,
        blank=True,
        verbose_name='Tono',
        help_text='Tono base (ej: G, Am, C#m)'
    )
    capo = models.PositiveSmallIntegerField(
        default=0,
        blank=True,
        verbose_name='Capo / Cejillo',
        help_text='Traste del cejillo (0 = sin capo)'
    )
    afinacion = models.CharField(
        max_length=50,
        default='Estándar (E A D G B E)',
        blank=True,
        verbose_name='Afinación'
    )
    notas_personales = models.TextField(
        blank=True,
        verbose_name='Notas de interpretación',
        help_text='Rasgueo, ritmo, intro, anotaciones personales'
    )
    created_at = models.DateTimeField(auto_now_add=True, verbose_name='Creado el')
    updated_at = models.DateTimeField(auto_now=True, verbose_name='Actualizado el')

    class Meta:
        verbose_name = 'Canción'
        verbose_name_plural = 'Canciones'
        ordering = ['titulo', 'artista']

    def __str__(self):
        if self.artista:
            return f"{self.titulo} - {self.artista}"
        return self.titulo

    def get_absolute_url(self):
        return reverse('canciones:detalle', args=[self.pk])

    def get_tocar_url(self):
        return reverse('canciones:tocar', args=[self.pk])

    def save(self, *args, **kwargs):
        if self.contenido:
            from apps.canciones.parser import sanitizar_contenido_musical
            self.contenido = sanitizar_contenido_musical(self.contenido)
        super().save(*args, **kwargs)


class FiguraAcordeCancion(models.Model):
    """
    Digitación personalizada de un acorde asociada exclusivamente a una canción
    específica (y por lo tanto a su propietario).
    Solo persiste datos numéricos estructurados validados; nunca almacena HTML,
    SVG ni JavaScript arbitrario.
    """
    cancion = models.ForeignKey(
        Cancion,
        on_delete=models.CASCADE,
        related_name='figuras_personalizadas',
        verbose_name='Canción',
        db_index=True
    )
    pitch_raiz = models.PositiveSmallIntegerField(
        verbose_name='Nota raíz (0-11)'
    )
    modificador = models.CharField(
        max_length=32,
        blank=True,
        default='',
        verbose_name='Modificador normalizado'
    )
    # -1 indica acorde sin bajo slash; 0..11 indica la clase de altura del bajo
    bajo_pitch = models.SmallIntegerField(
        default=-1,
        verbose_name='Bajo slash (-1 sin bajo, 0-11 con bajo)'
    )
    base_fret = models.PositiveSmallIntegerField(
        default=1,
        verbose_name='Traste inicial del diagrama'
    )
    # Lista de 6 enteros [6ª, 5ª, 4ª, 3ª, 2ª, 1ª]: -1 = X, 0 = abierta, >=1 = traste
    trastes = models.JSONField(
        verbose_name='Trastes por cuerda'
    )
    # Lista opcional de 6 enteros (0 = sin número, 1..4 = dedo)
    dedos = models.JSONField(
        default=list,
        blank=True,
        verbose_name='Dedos por cuerda'
    )
    # Opcional: [traste, cuerda_desde, cuerda_hasta] (ej: [1, 6, 1])
    cejilla = models.JSONField(
        null=True,
        blank=True,
        verbose_name='Cejilla opcional'
    )
    created_at = models.DateTimeField(auto_now_add=True, verbose_name='Creado el')
    updated_at = models.DateTimeField(auto_now=True, verbose_name='Actualizado el')

    class Meta:
        verbose_name = 'Figura de acorde personalizada'
        verbose_name_plural = 'Figuras de acordes personalizadas'
        ordering = ['pitch_raiz', 'modificador', 'bajo_pitch']
        constraints = [
            models.UniqueConstraint(
                fields=['cancion', 'pitch_raiz', 'modificador', 'bajo_pitch'],
                name='uniq_figura_acorde_por_cancion'
            )
        ]

    def __str__(self):
        from apps.canciones.parser import pitch_class_a_nota
        raiz = pitch_class_a_nota(self.pitch_raiz)
        bajo = f"/{pitch_class_a_nota(self.bajo_pitch)}" if self.bajo_pitch >= 0 else ""
        return f"{raiz}{self.modificador}{bajo} ({self.cancion.titulo})"

    def a_digitacion(self):
        """Convierte el registro persistido a DigitacionAcorde para el motor SVG existente."""
        from apps.canciones.diagramas import DigitacionAcorde
        dedos_val = None
        if isinstance(self.dedos, list) and len(self.dedos) == 6 and any(d > 0 for d in self.dedos):
            dedos_val = [int(d) for d in self.dedos]
        cejilla_val = None
        if isinstance(self.cejilla, list) and len(self.cejilla) == 3:
            cejilla_val = (int(self.cejilla[0]), int(self.cejilla[1]), int(self.cejilla[2]))
        return DigitacionAcorde(
            trastes=[int(t) for t in self.trastes],
            dedos=dedos_val,
            base_fret=int(self.base_fret),
            cejilla=cejilla_val
        )

    def save(self, *args, **kwargs):
        from apps.canciones.diagramas import normalizar_modificador
        self.modificador = normalizar_modificador(self.modificador)
        if self.bajo_pitch is None:
            self.bajo_pitch = -1
        super().save(*args, **kwargs)
