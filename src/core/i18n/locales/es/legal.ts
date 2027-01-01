/** The two texts a person accepts at sign-up. Keep them in step with what the app really does. */
export default {
  privacy: {
    title: 'Texto de privacidad',
    intro: 'Una explicación sencilla de lo que Catpa guarda y por qué.',
    account: {
      title: 'Cuenta',
      text: 'Tu correo y tu contraseña se guardan para que puedas iniciar sesión. La contraseña no se almacena de forma legible.',
    },
    profile: {
      title: 'Perfil y aspecto',
      text: 'Tu nombre de usuario, nombre, biografía, ciudad, foto y ajustes del avatar; tus ajustes de privacidad deciden quién puede verlos.',
    },
    social: {
      title: 'Amigos y publicaciones',
      text: 'Las amistades, bloqueos, publicaciones, comentarios, me gusta y tus comunidades y grupos se guardan para que la app funcione.',
    },
    messages: {
      title: 'Mensajes',
      text: 'Los mensajes y archivos adjuntos se guardan en el servidor para que las personas del chat puedan leerlos. No están cifrados de extremo a extremo. Si se denuncia un mensaje, los moderadores pueden ver una copia. La ubicación de tu teléfono solo se lee cuando la envías a un chat, una vez; no se te rastrea.',
    },
    places: {
      title: 'Lugares y eventos',
      text: 'Se guardan las salas en las que entras, tu posición en ellas y los eventos a los que te unes. Puedes ocultar a tus amigos el lugar en el que estás. En un cine privado los videos se abren en el reproductor de YouTube; también se aplica la política de privacidad de Google.',
    },
    games: {
      title: 'Juegos y recompensas',
      text: 'Se guardan los resultados, clasificaciones, nivel, monedas y objetos. Algunos juegos funcionan en un servidor aparte, que recibe tu nombre en el juego y tus jugadas.',
    },
    safety: {
      title: 'Seguridad',
      text: 'Las denuncias, decisiones de moderación y registros de seguridad de la cuenta se guardan para investigar abusos.',
    },
    usage: {
      title: 'Datos de uso',
      text: 'Si está activado, se envía qué pantallas se usan y qué tan rápida va la app con un número de instalación aleatorio, nunca tu nombre ni tus mensajes. Puedes desactivarlo en Ajustes. Si activas las notificaciones del teléfono, se guarda la dirección de notificaciones de tu teléfono y los textos breves pasan por Expo, Apple y Google; al cerrar sesión se borra la dirección.',
    },
    bugs: {
      title: 'Informes de problemas',
      text: 'Si pulsas el botón de informar y envías, llegan al equipo una imagen de la pantalla, tus marcas, tu nota y datos del teléfono y de la página (modelo, batería, tipo de conexión, velocidad, últimas páginas abiertas). Ves la imagen antes de enviarla y puedes quitarla. La imagen se borra a los 30 días y el informe a los 180 días. Puedes desactivar el botón en Ajustes.',
    },
    where: {
      title: 'Dónde se guarda',
      text: 'Los datos se guardan en Supabase, en servidores de Fráncfort. Tus datos no se venden.',
    },
    deletion: {
      title: 'Eliminación',
      text: 'Puedes eliminar tu cuenta en Ajustes. Se borran tu perfil, mensajes, publicaciones y recompensas; las denuncias y registros de moderación quedan sin tu nombre, y durante un año se conserva constancia de que hubo una eliminación, sin ningún dato tuyo.',
    },
    choices: {
      title: 'Tus opciones',
      text: 'En la pantalla de privacidad eliges quién ve tu perfil, quién puede escribirte o invitarte, tu estado en línea, si la búsqueda te encuentra y quién ve el marco de tu perfil.',
    },
  },
  terms: {
    title: 'Términos de uso',
    intro: 'Las reglas para usar Catpa. Última actualización: 28 de diciembre de 2026.',
    agreement: {
      title: 'Aceptación',
      text: 'Al crear una cuenta aceptas estos términos. Si no los aceptas, puedes echar un vistazo sin cuenta.',
    },
    age: {
      title: 'Edad',
      text: 'Debes tener al menos 13 años para crear una cuenta. Si tienes menos de 18, lee estos términos con tu madre, padre o tutor y cuenta con su permiso.',
    },
    account: {
      title: 'Tu cuenta',
      text: 'Tu cuenta es tuya y no se puede ceder. No compartas tu contraseña. No te hagas pasar por otra persona u organización.',
    },
    conduct: {
      title: 'Conducta',
      text: 'Están prohibidos el acoso, las amenazas, el discurso de odio, el contenido sexual, todo lo que pueda dañar a menores, el fraude, el spam y el contenido ilegal. No compartas información privada de otras personas sin su permiso.',
    },
    content: {
      title: 'Lo que compartes',
      text: 'Los textos, fotos y videos que compartes son tuyos y eres responsable de ellos. Nos permites guardarlos y mostrarlos a las personas que elijas para que la app funcione. No subas nada que no tengas derecho a compartir.',
    },
    fairPlay: {
      title: 'Juegos',
      text: 'Está prohibido hacer trampa, intentar cambiar resultados y abusar del sistema. Los resultados y recompensas obtenidos con trampas se pueden retirar.',
    },
    coins: {
      title: 'Monedas y objetos',
      text: 'Las monedas, fichas y objetos solo sirven dentro de la app. No tienen valor en dinero real, no se pueden cambiar por dinero ni vender fuera de la app.',
    },
    weddings: {
      title: 'Bodas',
      text: 'Las bodas en la app son simbólicas y no tienen efecto legal.',
    },
    safety: {
      title: 'Denuncias y medidas',
      text: 'Puedes denunciar a personas y contenidos que incumplan las reglas y bloquear a quien quieras. El contenido que incumple las reglas se puede retirar, y una cuenta se puede restringir o cerrar. Puedes apelar una decisión sobre tu cuenta en la app.',
    },
    service: {
      title: 'El servicio',
      text: 'Catpa sigue en desarrollo. Las funciones pueden cambiar o desaparecer, y el servicio puede interrumpirse. No podemos prometer que siempre funcione sin errores. Tus derechos legales no se ven afectados.',
    },
    ending: {
      title: 'Irte',
      text: 'Puedes eliminar tu cuenta en Ajustes cuando quieras. El aviso de privacidad explica qué se borra.',
    },
    changes: {
      title: 'Cambios',
      text: 'Estos términos pueden cambiar. El texto vigente siempre está en esta página.',
    },
  },
} as const;
