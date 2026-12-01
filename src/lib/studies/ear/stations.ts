/**
 * As atividades da Percepção em grupo, na ordem de um encontro: do mais fácil (achar um som e
 * segurar) ao mais solto (improvisar). Cada uma tem uma frase para o maestro conduzir.
 */
export interface Station {
  /** ?atividade=<id> */
  id: string;
  title: string;
  /** o que é, em uma linha */
  summary: string;
  /** como conduzir */
  howTo: string;
}

export const STATIONS: Station[] = [
  {
    id: "bordao",
    title: "Bordão e batimento",
    summary: "Um som contínuo para todos acharem e afinarem juntos.",
    howTo:
      "Ligue o bordão. Cada grupo toca a nota da tela e segura. Ouçam o “uá-uá”: quanto mais rápido, mais longe do som. Mexam até ele sumir.",
  },
  {
    id: "sobe-desce",
    title: "Sobe ou desce?",
    summary: "Duas notas: a segunda é mais aguda, mais grave ou igual?",
    howTo: "Toque e peça a resposta com a mão: para cima, para baixo ou reta. Só depois revele.",
  },
  {
    id: "achar-a-nota",
    title: "Achar a nota",
    summary: "Um som da escala: quem achar no instrumento levanta a mão.",
    howTo:
      "A tônica toca antes para situar. Deixe procurarem, revele e confiram juntos: cada grupo tem um nome para o mesmo som.",
  },
  {
    id: "eco",
    title: "Eco",
    summary: "Uma frase curta que o grupo repete de ouvido, sem partitura.",
    howTo:
      "Comece na tônica: ouçam a frase e, no compasso seguinte, todos repetem no tempo. Errou? Toque de novo. Revele para ler o que tocaram.",
  },
  {
    id: "acorde",
    title: "Montar o acorde",
    summary: "Cada naipe numa nota da tríade; troque maior por menor e ouçam a diferença.",
    howTo:
      "Entrem um de cada vez: fundamental, quinta, terça. Segurem e escutem o acorde. Depois só a terça muda: maior → menor.",
  },
  {
    id: "maior-menor",
    title: "Maior ou menor?",
    summary: "Um acorde: aberto e alegre (maior) ou fechado e triste (menor)?",
    howTo: "Toque, cada um vota com a mão (para cima = maior, para baixo = menor) e revele.",
  },
  {
    id: "intervalos",
    title: "Intervalos",
    summary: "Duas notas e a música que começa com esse salto.",
    howTo:
      "Comece com poucos intervalos bem diferentes (quinta e oitava). Cantem a música de referência e depois toquem o salto.",
  },
  {
    id: "ritmo",
    title: "Ritmo em eco",
    summary: "Dois compassos numa nota só: ouvir, repetir e depois ler.",
    howTo: "Ouçam com a contagem, repitam todos na nota da tela e revelem a partitura para conferir.",
  },
  {
    id: "primeira-nota",
    title: "Primeira nota",
    summary: "O começo de um arranjo do repertório: achem a 1ª nota da sua parte.",
    howTo:
      "Toque o começo e deixe cada um procurar a primeira nota de ouvido. Revele a lista: a 1ª nota de cada parte e o compasso.",
  },
  {
    id: "improviso",
    title: "Improviso",
    summary: "Bordão e as cinco notas da pentatônica: cada um inventa uma frase.",
    howTo:
      "Com o bordão ligado, cada um faz uma frase curta só com essas notas e o vizinho responde. Não existe nota errada aqui.",
  },
];

export const stationById = (id: string | null) => STATIONS.find((s) => s.id === id) ?? STATIONS[0]!;
