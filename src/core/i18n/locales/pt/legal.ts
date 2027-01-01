/** The two texts a person accepts at sign-up. Keep them in step with what the app really does. */
export default {
  privacy: {
    title: 'Texto de privacidade',
    intro: 'Uma explicação simples do que o Catpa guarda e por quê.',
    account: {
      title: 'Conta',
      text: 'Seu e-mail e sua senha são guardados para que você possa entrar. A senha não é armazenada de forma legível.',
    },
    profile: {
      title: 'Perfil e visual',
      text: 'Seu nome de usuário, nome, bio, cidade, foto e configurações do avatar; suas configurações de privacidade decidem quem pode vê-los.',
    },
    social: {
      title: 'Amigos e publicações',
      text: 'Amizades, bloqueios, publicações, comentários, curtidas e suas comunidades e grupos são guardados para que o app funcione.',
    },
    messages: {
      title: 'Mensagens',
      text: 'Mensagens e anexos são armazenados no servidor para que as pessoas da conversa possam lê-los. Eles não têm criptografia de ponta a ponta. Se uma mensagem for denunciada, os moderadores podem ver uma cópia dela. A localização do seu celular é lida só quando você a envia em uma conversa, uma vez; você não é rastreado.',
    },
    places: {
      title: 'Lugares e eventos',
      text: 'As salas em que você entra, sua posição nelas e os eventos de que participa são guardados. Você pode ocultar dos amigos o lugar em que está. Em um cinema privado, os vídeos abrem no player do próprio YouTube; a política de privacidade do Google também se aplica.',
    },
    games: {
      title: 'Jogos e recompensas',
      text: 'Resultados, rankings, nível, moedas e itens são guardados. Alguns jogos funcionam em um servidor de jogos separado, que recebe seu nome no jogo e suas jogadas.',
    },
    safety: {
      title: 'Segurança',
      text: 'Denúncias, decisões de moderação e registros de segurança da conta são guardados para investigar abusos.',
    },
    usage: {
      title: 'Dados de uso',
      text: 'Se ativado, quais telas são usadas e a velocidade do app são enviados com um número de instalação aleatório, nunca seu nome ou suas mensagens. Você pode desativar em Configurações. Se você ativar as notificações do celular, o endereço de notificação do aparelho é guardado e os textos curtos passam por Expo, Apple e Google; sair da conta apaga o endereço.',
    },
    bugs: {
      title: 'Relatos de problemas',
      text: 'Se você tocar no botão de relato e enviar, a equipe recebe uma imagem da tela, suas marcações, sua observação e dados do celular e da página (modelo, bateria, tipo de conexão, velocidade, últimas páginas abertas). Você vê a imagem antes de enviar e pode removê-la. A imagem é apagada depois de 30 dias e o relato depois de 180 dias. Você pode desligar o botão nas Configurações.',
    },
    where: {
      title: 'Onde fica guardado',
      text: 'Os dados ficam no Supabase, em servidores em Frankfurt. Seus dados não são vendidos.',
    },
    deletion: {
      title: 'Exclusão',
      text: 'Você pode excluir sua conta em Configurações. Seu perfil, mensagens, publicações e recompensas são removidos; denúncias e registros de moderação ficam sem o seu nome, e um registro de que houve uma exclusão, sem nenhum dado seu, é guardado por um ano.',
    },
    choices: {
      title: 'Suas escolhas',
      text: 'Na tela de privacidade você escolhe quem vê seu perfil, quem pode enviar mensagens ou convidar você, seu status online, se a busca encontra você e quem vê a moldura do seu perfil.',
    },
  },
  terms: {
    title: 'Termos de uso',
    intro: 'As regras para usar o Catpa. Última atualização: 28 de dezembro de 2026.',
    agreement: {
      title: 'Aceitação',
      text: 'Ao criar uma conta, você aceita estes termos. Se não aceitar, ainda pode dar uma olhada sem conta.',
    },
    age: {
      title: 'Idade',
      text: 'Você precisa ter pelo menos 13 anos para criar uma conta. Se tiver menos de 18, leia estes termos com um dos pais ou responsável e tenha a permissão dele.',
    },
    account: {
      title: 'Sua conta',
      text: 'Sua conta é sua e não pode ser repassada. Não compartilhe sua senha. Não finja ser outra pessoa ou organização.',
    },
    conduct: {
      title: 'Conduta',
      text: 'São proibidos assédio, ameaças, discurso de ódio, conteúdo sexual, tudo que possa prejudicar crianças, fraude, spam e conteúdo ilegal. Não compartilhe informações privadas de outras pessoas sem a permissão delas.',
    },
    content: {
      title: 'O que você compartilha',
      text: 'Os textos, fotos e vídeos que você compartilha são seus, e você é responsável por eles. Você nos permite armazená-los e mostrá-los às pessoas que escolher, para que o app funcione. Não envie nada que você não tenha direito de compartilhar.',
    },
    fairPlay: {
      title: 'Jogos',
      text: 'É proibido trapacear, tentar mudar resultados e abusar do sistema. Resultados e recompensas obtidos com trapaça podem ser retirados.',
    },
    coins: {
      title: 'Moedas e itens',
      text: 'Moedas, fichas de jogo e itens servem só dentro do app. Eles não têm valor em dinheiro real, não podem ser trocados por dinheiro nem vendidos fora do app.',
    },
    weddings: {
      title: 'Casamentos',
      text: 'Os casamentos no app são simbólicos e não têm efeito legal.',
    },
    safety: {
      title: 'Denúncias e medidas',
      text: 'Você pode denunciar pessoas e conteúdos que violem as regras e bloquear quem quiser. O conteúdo que viola as regras pode ser removido, e uma conta pode ser restrita ou encerrada. Você pode recorrer de uma decisão sobre sua conta no app.',
    },
    service: {
      title: 'O serviço',
      text: 'O Catpa ainda está em desenvolvimento. Recursos podem mudar ou ser removidos, e o serviço pode ser interrompido. Não podemos prometer que ele sempre funcione sem erros. Seus direitos previstos em lei não são afetados.',
    },
    ending: {
      title: 'Sair',
      text: 'Você pode excluir sua conta em Configurações quando quiser. O aviso de privacidade diz o que é apagado.',
    },
    changes: {
      title: 'Mudanças',
      text: 'Estes termos podem mudar. O texto atual está sempre nesta página.',
    },
  },
} as const;
