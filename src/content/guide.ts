// Conteúdo do guia do utilizador.
// Marcação suportada nos textos:
//   **negrito**
//   [[balde]] ou [[baldes|balde]]  -> palavra sublinhada que abre a definição do glossário
//                                     (texto visível | chave do glossário)
// Regra de escrita: sem travessões longos; frases curtas; nomes exatos dos botões e ecrãs.

export type Block =
  | { t: 'p'; text: string }
  | { t: 'steps'; items: string[] }
  | { t: 'list'; items: string[] }
  | { t: 'tip'; text: string }
  | { t: 'example'; text: string; items?: string[] }

export interface GuideSub {
  title: string
  blocks: Block[]
}

export interface GuideSection {
  id: string
  title: string
  kicker: string
  summary: string
  blocks: Block[]
  subs?: GuideSub[]
}

export const GUIDE: GuideSection[] = [
  {
    id: 'comecar',
    title: 'Começar',
    kicker: 'Essencial',
    summary: 'A ideia da app, três conceitos, o ciclo do mês e um caso concreto.',
    blocks: [
      {
        t: 'p',
        text: 'A Contas parte de uma ideia simples: **primeiro decides para onde vai o dinheiro (o [[plano]]), depois registas o que aconteceu e comparas.** Os saldos nunca são escritos à mão: são sempre calculados a partir do plano e dos movimentos.',
      },
      {
        t: 'tip',
        text: 'As palavras sublinhadas têm explicação: toca ou clica nelas para ver. No fim do guia está o glossário completo.',
      },
    ],
    subs: [
      {
        title: 'Três ideias para começar',
        blocks: [
          {
            t: 'list',
            items: [
              '**Conta corrente**: a conta do dia a dia, de onde pagas as despesas.',
              '**Poupança**: o dinheiro que guardas à parte, por exemplo numa conta poupança. Na Contas esse dinheiro está dividido em [[baldes|balde]]. Cada balde é uma divisão virtual (por exemplo Emergência, Férias, Carro). O dinheiro está todo na mesma conta do banco, e é a Contas que sabe quanto pertence a cada balde.',
              '**Plano do mês**: a decisão de quanto do rendimento vai para despesas, para cada balde e para investimentos.',
            ],
          },
        ],
      },
      {
        title: 'O ciclo do mês',
        blocks: [
          { t: 'p', text: 'Cada mês segue o mesmo ciclo:' },
          {
            t: 'steps',
            items: [
              '**Planeia o mês** em Planeamento: rendimentos, despesas, poupanças e investimentos, até a [[alocação]] chegar a 100%.',
              '**Aplica o plano** com o botão "Aplicar plano". A partir daí, os saldos dos baldes passam a contar o que planeaste.',
              '**Faz as transferências no banco**: o cartão "Transferir agora para a poupança" diz quanto passar da conta corrente.',
              '**Durante o mês**, importa o extrato em Gastos e põe cada gasto na sua categoria.',
              '**Revê** no Overview e no Analytics: o que planeaste contra o que realmente gastaste.',
            ],
          },
          {
            t: 'tip',
            text: 'Não precisas de registar cada café. O plano diz o que esperas gastar por categoria, e o extrato do banco mostra o que aconteceu. Importar o extrato uma vez por semana chega.',
          },
        ],
      },
      {
        title: 'Conhece a Marta',
        blocks: [
          {
            t: 'p',
            text: 'Para mostrar a app a funcionar, este guia segue uma pessoa fictícia. A **Marta** tem 34 anos, vive no Porto e recebe 1 800 € de salário líquido por mês. Tem um quarto da sua casa arrendado a outra pessoa, que lhe paga 300 € de renda por mês, por volta do dia 8. Vais ver o caso dela em quadros como o seguinte, ao longo do guia.',
          },
          {
            t: 'example',
            text: 'O plano mensal da Marta:',
            items: [
              '**Rendimentos** (2 100 €): Salário 1 800 € e Renda do quarto 300 € (marcada como "[[chega depois]]", porque entra depois do salário).',
              '**Despesas** (1 240 €): Casa 650 €, Supermercado 280 €, Lazer 120 €, Transportes 90 €, Seguros 60 €, Saúde 40 €.',
              '**Baldes de poupança** (760 €): Fundo de emergência 300 €, Férias 150 € (objetivo de 1 800 € até julho), Carro 160 €, Geral 150 €.',
              '**Investimento** (100 €): débito automático para um PPR.',
              'Somando tudo dá 2 100 €, ou seja, a alocação está em 100%. A app mostra "Deixar na conta corrente: 1 240 €" e "Transferir agora para a poupança: 460 €" (os 760 € de poupança menos os 300 € da renda, que ainda não chegou). Quando a renda cair, por volta do dia 8, a Marta transfere esses 300 € para a poupança nesse mesmo dia, e a poupança do mês fica com os 760 € completos.',
            ],
          },
        ],
      },
      {
        title: 'Primeira configuração',
        blocks: [
          {
            t: 'p',
            text: 'Na primeira vez, a app guia-te por um pequeno onboarding. Cria só o que precisas, porque podes editar tudo mais tarde em Definições.',
          },
          {
            t: 'list',
            items: [
              '**Fontes de rendimento**: de onde entra dinheiro todos os meses (ex.: salário, renda).',
              '**Despesas**: as categorias do teu orçamento mensal (ex.: Casa, Carro, Lazer). Podes detalhar cada uma em subcategorias.',
              '**Baldes de poupança**: "Fixo" é para poupança contínua e "[[objetivo|Objetivo]]" é para uma meta com valor e data.',
              '**Veículos de investimento**: só para acompanhares o total investido fora da app (ex.: ETFs, Certificados de Aforro).',
            ],
          },
          {
            t: 'p',
            text: 'Os valores atuais que indicares ficam registados como o saldo no fim do mês passado.',
          },
        ],
      },
      {
        title: 'Visita guiada e partes que abrem aos poucos',
        blocks: [
          {
            t: 'p',
            text: 'Quando terminas a configuração, a Contas mostra-te onde está cada coisa numa **visita guiada** curta. Podes sair quando quiseres e repeti-la em Definições → Primeiros passos. As partes novas também oferecem uma visita de menos de um minuto, na primeira vez que as abres.',
          },
          {
            t: 'p',
            text: 'Para começares com calma, três partes abrem aos poucos numa conta nova: **Investimento** ao fim de cerca de 1 mês, **Analytics** ao fim de cerca de 2 e **Projeções** ao fim de cerca de 3. Quando uma abre, a Contas avisa-te no Overview.',
          },
          {
            t: 'tip',
            text: 'Não queres esperar? Em cada parte fechada há o botão "Desbloquear já". Em Definições → Primeiros passos podes desbloquear tudo, ou desativar o desbloqueio progressivo. Contas que já estavam em uso ficam sempre com tudo aberto.',
          },
        ],
      },
      {
        title: 'Instalar a app',
        blocks: [
          {
            t: 'p',
            text: '**Instala a Contas no ecrã principal** do telemóvel ou do computador e usa sempre essa app. Os dados guardados no browser não passam para a app instalada, por isso instala antes de preencheres.',
          },
        ],
      },
    ],
  },
  {
    id: 'usar',
    title: 'Usar a Contas',
    kicker: 'Guia de utilização',
    summary: 'O que fazer no dia a dia, em cada semana e no fim de cada mês.',
    blocks: [
      {
        t: 'p',
        text: 'A Contas usa-se em três ritmos. **No dia a dia** só olhas e registas o que acontece. **Uma vez por semana** dás cinco minutos para manter tudo em ordem. **No fim do mês** fechas o mês e preparas o seguinte. Cada parte abaixo diz em que ritmo se encaixa.',
      },
    ],
    subs: [
      {
        title: 'Dia a dia: ver onde está o dinheiro',
        blocks: [
          {
            t: 'p',
            text: 'O **Overview** responde a isso num olhar. Por baixo vês cada balde e a evolução ao longo do tempo. No topo estão quatro valores:',
          },
          {
            t: 'list',
            items: [
              '**Total poupado**: tudo o que juntaste, ou seja, o dinheiro na conta poupança mais o que está investido.',
              '**[[na conta do banco|Na conta do banco]]**: só a parte que deve estar na tua **conta poupança** (a soma dos baldes). Não inclui investimentos.',
              '**Investidos**: o que está nos veículos de investimento.',
              '**Taxa de poupança** do mês: a parte do rendimento que vai para poupança e investimento.',
            ],
          },
          {
            t: 'p',
            text: 'Se "Na conta do banco" for diferente do saldo da tua conta poupança, o ícone de ajuda explica porquê (por exemplo, uma renda que ainda não chegou).',
          },
          {
            t: 'example',
            text: 'A meio do mês, a Marta abre o Overview. Vê Total poupado 13 580 €, que é Na conta do banco 9 460 € mais Investidos 4 120 €. Abre a app do banco, vê que a conta poupança tem 9 460 € e o valor bate, por isso não há nada a fazer.',
          },
        ],
      },
      {
        title: 'Dia a dia: registar gastos',
        blocks: [
          {
            t: 'p',
            text: 'Em Gastos, usa "Importar extrato" e envia o PDF ou Excel do banco. A app lê as linhas e **revês tudo antes de importar**. O ficheiro não é guardado em lado nenhum.',
          },
          {
            t: 'p',
            text: 'Um Excel com tabela de movimentos é lido diretamente, sem IA e sem chave. A data de cada gasto é a do movimento (quando o dinheiro saiu da conta). Se o extrato trouxer saldos, a app avisa quando as contas não batem, porque pode faltar uma linha. Reforços e mobilizações da poupança e transferências para ti vêm desmarcados, e podes marcá-los. Só se sugere categoria quando há certeza: o mesmo comerciante já categorizado da mesma forma, ou a mesma transferência (mesmo recetor e valor). O resto fica sem categoria para escolheres. Quando a categoria escolhida é um balde de poupança, a linha mostra uma etiqueta com o nome do balde: a saída é criada ao importar. Clica na etiqueta para não a criar. Em Gastos, o filtro de categoria "Pago pela poupança, sem movimento" mostra os que ainda não têm saída. Para PDFs usa-se IA (OpenAI) com a tua própria chave, em Definições → OpenAI. A app avisa se uma linha parece repetida de um gasto que já tens.',
          },
          { t: 'tip', text: 'A importação de extratos está disponível no computador. No telemóvel consultas tudo, mas não importas.' },
          {
            t: 'example',
            text: 'Ao domingo, a Marta descarrega o extrato do banco em PDF e importa-o em Gastos. Vêm 54 linhas, a app sugere categoria para 51, e ela corrige as 3 restantes antes de confirmar.',
          },
        ],
      },
      {
        title: 'Dia a dia: dar categoria aos gastos',
        blocks: [
          {
            t: 'p',
            text: 'Cada gasto tem uma **[[categoria]] do plano**, que é a mesma categoria que planeaste em Planeamento. É assim que a app compara o planeado com o real. A [[subcategoria]] é opcional e serve para detalhar (ex.: Casa → Eletricidade).',
          },
          {
            t: 'p',
            text: 'Gastos sem categoria aparecem num aviso e não contam em nenhuma despesa planeada. Para muitos de uma vez, seleciona-os e usa a edição em grupo.',
          },
          {
            t: 'example',
            text: 'No extrato aparece "PINGO DOCE MATOSINHOS" com 42,30 €. A Marta escolhe a categoria Supermercado. Da vez seguinte, a app já reconhece o comerciante e sugere Supermercado sozinha.',
          },
        ],
      },
      {
        title: 'Dia a dia: gasto pago pela poupança',
        blocks: [
          {
            t: 'p',
            text: 'Quando um gasto sai da poupança (e não do orçamento do mês), escolhe como categoria um balde de poupança, por exemplo Geral. Esse gasto **não conta contra o orçamento do mês** e fica em "[[fora do plano|Fora do plano]]".',
          },
          {
            t: 'p',
            text: 'Isto não mexe no saldo do balde. Para a poupança refletir a saída, usa "Criar movimento de poupança" no gasto e confirma. A app pede confirmação em dois passos para não criares movimentos por engano.',
          },
          {
            t: 'example',
            text: 'A Marta pagou 180 € ao dentista com dinheiro da poupança. Põe como categoria o balde Geral, usa "Criar movimento de poupança" e o saldo do balde Geral desce 180 €. O orçamento de Saúde não é afetado.',
          },
          {
            t: 'p',
            text: 'Se fizeres o contrário (tiras o dinheiro da poupança primeiro e só importas o extrato dias depois), a app ajuda. Ao importar, procura um movimento de poupança com **exatamente o mesmo valor** até 7 dias antes ou depois. Se encontrar, mostra-o na linha e tu escolhes "É este" ou "Não é nenhum destes". **A app nunca liga nada sozinha.**',
          },
          {
            t: 'p',
            text: 'Ao confirmar, o gasto fica ligado a esse movimento: usa o balde como categoria, herda o título que deste ao movimento e já não precisas de "Criar movimento de poupança". Se apagares o gasto, o movimento mantém-se.',
          },
          {
            t: 'example',
            text: 'A Marta tirou 42,80 € do balde Geral para uma prenda de Natal e registou o movimento "Prenda mãe". Uma semana depois importa o extrato e a linha "LOJA XPTO 42,80" mostra "Possível movimento: Prenda mãe". Ela confirma, e o gasto passa a chamar-se "Prenda mãe".',
          },
        ],
      },
      {
        title: 'Dia a dia: movimentos entre baldes',
        blocks: [
          {
            t: 'p',
            text: 'Em Movimentos usas "+ Movimento" para registar depósitos, saídas e **transferências entre baldes**. O saldo de cada balde é sempre: o que foi planeado mais os movimentos. No computador, clica nas linhas para ver a soma das que escolheste (Shift+clique apanha um intervalo).',
          },
          {
            t: 'example',
            text: 'A Marta decide mudar 100 € do balde Carro para o Fundo de emergência. Faz uma transferência em Movimentos. O Total poupado não muda, só a divisão entre os dois baldes.',
          },
        ],
      },
      {
        title: 'Semana: a rotina de cinco minutos',
        blocks: [
          { t: 'p', text: 'Uma vez por semana, no computador:' },
          {
            t: 'steps',
            items: [
              '**Importa o extrato** em Gastos desde a última vez.',
              '**Classifica** os gastos sem categoria. O aviso no topo diz quantos faltam.',
              '**Vê a secção "Atenção"** no Overview: avisa quando uma categoria está acima do ritmo do mês ou quando há gastos por classificar.',
              '**Confirma rendas que chegaram depois do salário**: em "A transferir quando chegar", usa "Já transferi" quando passares o valor para a poupança.',
              '**Compara** o valor "Na conta do banco" com o saldo da tua conta poupança. Se houver diferença, procura o gasto ou movimento em falta.',
            ],
          },
          {
            t: 'example',
            text: 'Num domingo, dia 15, a secção Atenção diz à Marta: "Supermercado: já gastaste 78% do plano, acima do ritmo do mês". Ela decide gastar menos nas compras da segunda quinzena.',
          },
        ],
      },
      {
        title: 'Fim do mês: fechar e preparar o seguinte',
        blocks: [
          { t: 'p', text: 'Perto do fim do mês financeiro, faz este fecho:' },
          {
            t: 'steps',
            items: [
              '**Revê o mês** em Analytics: o plano contra o real por categoria, e o que ficou fora do plano.',
              '**Prepara o plano seguinte** em Planeamento: ajusta rendimentos, despesas e poupanças. A alocação tem de chegar a 100% para poderes aplicar.',
              '**Aplica o plano** quando puderes. O botão só abre a partir de 3 dias antes de o mês começar.',
              '**Faz as transferências** no banco: deixa o valor de "Deixar na conta corrente" e transfere o de "Transferir agora para a poupança".',
            ],
          },
          {
            t: 'tip',
            text: '**Opcional:** aproveita o fim do mês para exportar uma cópia de segurança em Definições → Dados. É um ficheiro com os teus dados financeiros, por isso guarda-o em privado. Também é útil antes de mudares de dispositivo.',
          },
          {
            t: 'example',
            text: 'A 29 de outubro, a Marta revê o Analytics. Nos últimos três meses gastou em Supermercado 310 €, 305 € e 320 €, sempre acima dos 280 € planeados. Não é descuido: os preços subiram mesmo, por isso é o plano que está desatualizado. Em Planeamento sobe Supermercado para 310 € em novembro e baixa o balde Geral de 150 € para 120 €, para a alocação continuar em 100%. Aplica o plano e transfere 430 € para a poupança nesse dia (730 € de poupança menos os 300 € da renda). Os 300 € que faltam só os transfere quando a renda cair, por volta do dia 8.',
          },
        ],
      },
      {
        title: 'Mês: rendimentos que chegam depois do salário',
        blocks: [
          {
            t: 'p',
            text: 'Se um rendimento (por exemplo uma renda) só chega depois do salário, marca-o como "Chega depois" em "Quando chega?". Esse valor **não entra na transferência de agora**: transferes só o resto e, **quando ele chegar, transferes esse valor para a poupança logo nesse dia**, para a poupança ficar completa.',
          },
          {
            t: 'p',
            text: 'Conta sempre para o total de rendimento e para a alocação de 100%. O dia previsto é só um lembrete.',
          },
          {
            t: 'example',
            text: 'A renda do quarto (300 €) cai no dia 8. Nesse mesmo dia, a Marta transfere os 300 € para a poupança no banco e toca em "Já transferi", em "A transferir quando chegar". O cartão fica marcado como "Transferido" e a poupança do mês fica completa: 430 € transferidos no fim do mês anterior mais 300 € agora, ou seja, 730 €.',
          },
        ],
      },
      {
        title: 'Mês: o mês financeiro',
        blocks: [
          {
            t: 'p',
            text: 'Por defeito o mês começa no dia 1. Se recebes o salário a meio ou no fim do mês, podes começar o [[mês financeiro]] nessa data. Define o padrão em Definições → Início do mês financeiro.',
          },
          {
            t: 'p',
            text: 'Os dias possíveis vão do dia 20 do mês anterior até ao dia 5. Para mudar só um mês, abre esse mês em Planeamento e usa "alterar" ao lado das datas (no computador).',
          },
          {
            t: 'example',
            text: 'A Marta passou a receber o salário a 25. Definiu o início do mês financeiro para o dia 25. Agora o mês de dezembro vai de 25 de novembro a 24 de dezembro, e o plano segue essas datas.',
          },
        ],
      },
    ],
  },
  {
    id: 'avancado',
    title: 'Avançado',
    kicker: 'Quando já dominas o resto',
    summary: 'Analytics, Projeções, Investimento e outras ferramentas.',
    blocks: [
      {
        t: 'p',
        text: 'Estas partes não são precisas no início. Vale a pena voltar a elas depois de um ou dois meses a usar a app.',
      },
    ],
    subs: [
      {
        title: 'Analytics',
        blocks: [
          {
            t: 'p',
            text: 'Mostra, para cada categoria, o **plano contra o real**, mês a mês, e o que ficou "Fora do plano" (gastos pagos pela poupança ou sem categoria).',
          },
          {
            t: 'list',
            items: [
              'A secção **Atenção** avisa de categorias acima do ritmo, acima do plano três meses seguidos, ou gastos sem categoria.',
              'Se uma categoria tem subcategorias, podes ver o detalhe por subcategoria.',
              'Marca uma categoria com a estrela para ela abrir por defeito no gráfico.',
              'Podes ignorar um alerta que não te interessa. A app pede confirmação.',
            ],
          },
          {
            t: 'example',
            text: 'Em outubro, a secção Atenção avisa a Marta de que Supermercado está acima do plano há 3 meses seguidos. Ao abrir o detalhe, vê os valores de cada mês (310 €, 305 € e 320 €, contra 280 € planeados). Como os preços subiram mesmo, não tenta gastar menos: atualiza o plano para 310 €, como no exemplo do fim do mês.',
          },
        ],
      },
      {
        title: 'Projeções',
        blocks: [
          {
            t: 'p',
            text: 'A projeção usa o **plano atual como base para os meses futuros**. Podes editar qualquer célula para refletir o que já sabes que vai acontecer (uma viagem, um seguro anual, um carro novo).',
          },
          {
            t: 'list',
            items: [
              '"+ Movimento" acrescenta um movimento previsto a um mês futuro. Quando acontecer, regista-o em Movimentos e marca-o como feito, para não contar a dobrar.',
              '"+ Objetivo" cria uma meta com valor e data, e a app diz quanto poupar por mês.',
              '"Sincronizar com a realidade" volta a ancorar a projeção nos saldos reais, mantendo as tuas alterações ao futuro.',
              '"Saldos projetados" avisa se algum balde vai ficar negativo.',
            ],
          },
          {
            t: 'p',
            text: 'Há movimentos previstos que se gastam aos poucos, como as prendas de Natal. Em vez de os marcares como feitos à mão, **liga-os ao registar a saída**: em Movimentos, ao criar (ou editar) uma saída, usa "Ligar a um movimento previsto nas Projeções" e escolhe o previsto. Depois diz o que aquela saída é: **só uma parte** (o previsto desce esse valor e continua aberto) ou **o valor total** (o previsto ajusta-se ao valor real e fica concluído, e o que sobrar deixa de contar). A app pede confirmação antes de guardar.',
          },
          {
            t: 'p',
            text: 'Os movimentos ligados mostram um pequeno ícone das Projeções. No computador, o ícone leva-te à linha certa nas Projeções, onde uma setinha abre a lista de entradas, com o valor original e o que ainda falta. Se apagares o movimento, o valor volta ao previsto. Esta opção só aparece depois de as Projeções abrirem.',
          },
          {
            t: 'example',
            text: 'A Marta previu 300 € de "Prendas de Natal" em dezembro. Compra um presente de 60 €, regista a saída do balde Geral e liga-a a esse previsto como "só uma parte". O previsto passa a 240 €. Quando compra as mochilas dos sobrinhos (previstas a 100 €) por 80 €, liga como "valor total": o previsto fica em 80 € e concluído.',
          },
          {
            t: 'example',
            text: 'A Marta quer ir a Itália em julho de 2027 e já tem o balde Férias, um objetivo de 1 800 €. Em Projeções vê que, ao ritmo de 150 € por mês, atinge os 1 800 € em janeiro, bem antes de julho. Acrescenta também o seguro anual do carro, 480 € em março, com "+ Movimento". A projeção mostra que o balde Carro desce em março mas continua positivo, por isso ela não precisa de mexer na entrada mensal.',
          },
        ],
      },
      {
        title: 'Investimento',
        blocks: [
          {
            t: 'p',
            text: 'Um [[veículo]] é onde está investido o dinheiro (por exemplo uma corretora ou um PPR). Dentro dele podes ter vários **ativos**.',
          },
          {
            t: 'list',
            items: [
              '**[[checkpoint|Checkpoint]]**: regista o valor atual de um veículo ou ativo numa data. O ganho e a taxa anualizada calculam-se a partir dos checkpoints. Atualiza-os de vez em quando: a app avisa quando o último tem mais de seis meses.',
              '**Distribuir**: reparte o "[[saldo livre]]" do veículo (dinheiro ainda não atribuído a nenhum ativo) pelos ativos.',
              '**Movimento direto**: depósitos e resgates que entram ou saem do veículo.',
              '**Projeção por ativo**: indica a taxa anual esperada, a entrada mensal e o aumento anual para ver onde podes chegar.',
            ],
          },
          {
            t: 'example',
            text: 'O PPR da Marta é um veículo. No último dia de cada mês, ela abre a app do banco, vê que o PPR vale 4 205 € e regista um checkpoint com esse valor. A Contas calcula o ganho desde o início e a taxa anual.',
          },
        ],
      },
      {
        title: 'Gastos em detalhe',
        blocks: [
          {
            t: 'list',
            items: [
              'A lista mostra sempre os 150 gastos mais recentes. Usa "Mostrar mais" para ver mais.',
              'Filtra por mês, categoria, subcategoria ou tags. O cartão "Total filtrado" no topo soma os gastos que estão a ser mostrados.',
              '**Tags**: ao editar um gasto, junta as tags que quiseres (várias por gasto), por exemplo "Férias" ou "Prenda". No filtro, a lista de tags tem pesquisa e podes escolher várias: aparecem os gastos que tenham qualquer uma delas. Na edição em grupo podes juntar ou tirar tags de vários gastos.',
              'Clica num gasto para editar o nome, a categoria ou a subcategoria.',
              '"Exportar CSV" guarda os gastos num ficheiro.',
            ],
          },
          {
            t: 'example',
            text: 'A Marta importou sem querer o mesmo extrato duas vezes. Antes de confirmar, a app avisou que várias linhas pareciam repetidas, e ela desmarcou-as.',
          },
        ],
      },
      {
        title: 'Definições úteis',
        blocks: [
          {
            t: 'list',
            items: [
              '**Renomear**: usa o lápis ao lado do nome de uma categoria, balde, veículo ou ativo. O histórico mantém-se.',
              '**Arquivar** em vez de apagar: uma linha arquivada deixa de aparecer, mas o histórico fica. Tem de estar a 0 no mês atual e nos futuros.',
              '**Despesas antigas com valores**: associa categorias antigas às categorias do plano, para os gastos antigos contarem no Analytics.',
              '**Sincronização**: cria um espaço partilhado para usares a app em vários dispositivos ou em família. É identificado por um código secreto. Quem tiver o código vê os mesmos dados.',
              '**Saídas de poupança automáticas**: limpa movimentos que versões antigas criaram sozinhos ao categorizar gastos.',
            ],
          },
          {
            t: 'example',
            text: 'A Marta vendeu o carro. Pôs o balde Carro a 0 no mês atual e nos seguintes e arquivou-o. O balde deixou de aparecer nas listas, mas o histórico de quando o tinha continua nos gráficos.',
          },
        ],
      },
      {
        title: 'Menus visíveis e Imóveis',
        blocks: [
          {
            t: 'p',
            text: 'Em Definições → Menus visíveis escolhes que menus aparecem. Investimento e Guia estão ligados por defeito. **Imóveis** está desligado: liga-o se tens casas arrendadas. Esconder um menu não apaga nada.',
          },
          {
            t: 'p',
            text: 'A página Imóveis só está disponível no computador e é independente do resto da app. Adiciona cada casa com o mês desde que está arrendada (pode ser antigo), a renda, a prestação, as despesas fixas e o imposto. As despesas fixas têm nome e podem ser mensais ou anuais (as anuais, como o IMI, são divididas por 12). O capital investido e o valor do imóvel são opcionais.',
          },
          {
            t: 'list',
            items: [
              '**Lucro bruto**: renda menos prestação, despesas fixas e despesas pontuais.',
              '**Lucro líquido**: o lucro bruto menos o imposto sobre a renda.',
              '**Margem**: quanto da renda sobra, sem contar despesas pontuais.',
              '**Retorno**: lucro líquido anualizado a dividir pelo capital investido.',
              '**Rentabilidade bruta**: renda anualizada a dividir pelo valor do imóvel.',
            ],
          },
          {
            t: 'tip',
            text: 'Passa o rato por cima de um valor ou do cabeçalho de uma coluna para ver a fórmula com os teus números. Quando um valor muda, usa "A partir de…" para a mudança valer só daí em diante. A tabela tem scroll e o total fica sempre visível em baixo.',
          },
        ],
      },
    ],
  },
]

export const FAQ: { q: string; a: string }[] = [
  {
    q: 'Porque é que não consigo aplicar o plano?',
    a: 'Há duas razões possíveis. A [[alocação]] tem de estar em 100%, sem diferença. E só podes aplicar o plano a partir de 3 dias antes de o mês financeiro começar, e depois de aplicares os meses anteriores.',
  },
  {
    q: 'O valor "Na conta do banco" não bate com o saldo da minha conta poupança.',
    a: 'Procura um gasto por importar, um movimento por registar ou um rendimento que ainda não chegou (o ícone de ajuda no cartão lista o que está pendente). Se for um erro antigo, podes forçar o saldo de um balde no Overview.',
  },
  {
    q: 'Posso usar a app no telemóvel?',
    a: 'Sim. No telemóvel consultas o Overview, o Planeamento (só leitura), os Movimentos e os Gastos. Editar o plano e importar extratos faz-se no computador.',
  },
  {
    q: 'Os meus dados estão seguros?',
    a: 'Por defeito ficam só no teu dispositivo, sem conta nem servidor. Se ligares um espaço partilhado, ficam também guardados na nuvem, protegidos por um código secreto que só tu partilhas. Faz cópias de segurança de vez em quando.',
  },
  {
    q: 'Mudei de telemóvel. Como levo os dados?',
    a: 'No dispositivo antigo, exporta uma cópia em Definições → Dados. No novo, instala a app e importa o ficheiro. Se usas um espaço partilhado, basta introduzir o código.',
  },
  {
    q: 'Apaguei uma categoria e perdi o histórico?',
    a: 'Não. Uma categoria com gastos não se apaga, só se arquiva. Arquivar esconde a linha mas mantém o histórico.',
  },
]

// `id` é a chave usada nas marcações [[...]] do conteúdo.
export const GLOSSARY: { id: string; term: string; def: string }[] = [
  {
    id: 'alocação',
    term: 'Alocação',
    def: 'A distribuição do rendimento do mês por despesas, poupanças e investimentos. Tem de chegar a 100% para poderes aplicar o plano.',
  },
  {
    id: 'aplicar plano',
    term: 'Aplicar plano',
    def: 'Confirmar o plano do mês. A partir daí os saldos dos baldes contam o que planeaste.',
  },
  {
    id: 'balde',
    term: 'Balde',
    def: 'Uma divisão virtual do dinheiro que tens numa conta poupança geral. Por exemplo, com 10 000 € na poupança podes ter 6 000 € no balde Emergência, 2 000 € em Férias e 2 000 € em Carro. O dinheiro está todo na mesma conta do banco, e a Contas sabe quanto pertence a cada balde.',
  },
  {
    id: 'categoria',
    term: 'Categoria',
    def: 'Um grupo de despesas do teu orçamento, como Casa, Carro ou Lazer. Cada gasto pertence a uma categoria.',
  },
  {
    id: 'chega depois',
    term: 'Chega depois',
    def: 'Rendimento que entra depois do salário. Não conta para a transferência de agora, mas conta para os 100% da alocação. Quando chega, transferes esse valor para a poupança nesse mesmo dia.',
  },
  {
    id: 'checkpoint',
    term: 'Checkpoint',
    def: 'O valor de um investimento numa data. Serve para calcular o ganho e a taxa anualizada.',
  },
  {
    id: 'débito automático',
    term: 'Débito automático',
    def: 'Dinheiro que sai da conta direto para um veículo de investimento, sem passar pelos baldes.',
  },
  {
    id: 'fora do plano',
    term: 'Fora do plano',
    def: 'Gastos que não contam contra o orçamento do mês: pagos pela poupança ou sem categoria.',
  },
  {
    id: 'mês financeiro',
    term: 'Mês financeiro',
    def: 'O período que a app trata como "um mês". Por defeito é o mês do calendário, mas pode começar noutro dia (por exemplo no dia em que recebes o salário).',
  },
  {
    id: 'na conta do banco',
    term: 'Na conta do banco',
    def: 'No Overview, a soma dos baldes de poupança: o valor que deve estar na tua conta poupança do banco, sem contar com os investimentos.',
  },
  {
    id: 'objetivo',
    term: 'Objetivo',
    def: 'Um balde com valor e data (por exemplo, um carro novo). A app diz quanto poupar por mês para o atingires.',
  },
  {
    id: 'plano',
    term: 'Plano',
    def: 'A decisão do mês sobre para onde vai o dinheiro: despesas, cada balde de poupança e investimentos.',
  },
  {
    id: 'saldo livre',
    term: 'Saldo livre',
    def: 'Dinheiro de um veículo de investimento que ainda não está atribuído a nenhum ativo.',
  },
  {
    id: 'subcategoria',
    term: 'Subcategoria',
    def: 'Um detalhe de uma categoria. Por exemplo, em Casa podes ter Eletricidade, Água e Gás.',
  },
  {
    id: 'veículo',
    term: 'Veículo',
    def: 'Onde está investido o dinheiro (corretora, PPR, certificados). Contém um ou mais ativos.',
  },
]
