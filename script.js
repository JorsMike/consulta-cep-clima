// --- CONFIGURAÇÃO INICIAL ---

// Chave da API do OpenWeatherMap.
const OPENWEATHER_API_KEY = 'a8fa11182eb49e859b2fb8a310084290'; 

// --- VARIÁVEIS GLOBAIS DE ESTADO ---

// Usamos 'let' pois seus valores mudarão durante a execução.
// Controla o 'setInterval' do relógio (para podermos pará-lo depois)
let clockInterval = null; 
// Controla o 'setInterval' da atualização do clima (para podermos pará-lo)
let weatherRefreshInterval = null; 

// Armazena o fuso horário (diferença em segundos do UTC) da cidade pesquisada.
// Ex: -10800 para Brasília (UTC-3)
let currentCityTimezoneOffset = null; 

// Armazenam os dados da última pesquisa válida.
// Usados para a atualização automática de 10 minutos.
let lastSearchedCity = null;
let lastSearchedUF = null;
let lastSearchedLat = null;
let lastSearchedLon = null;

// --- REGISTRO DE EVENTOS ---
// Define o que acontece quando o usuário interage com a página.

// 1. Quando o usuário pressiona "Enter" no campo do CEP
document.getElementById('cepInput').addEventListener('keypress', function(e) {
    if (e.key === 'Enter') {
        consultarTudo(); // Chama a função principal
    }
});

// 2. Quando o usuário clica no botão "Limpar"
document.getElementById('clear').addEventListener('click', function() {
    limparDados(); // Chama a função de limpeza
});


// --- FUNÇÕES PRINCIPAIS ---

/**
 * Função: limparDados
 * Limpa todos os dados da tela e reseta o estado da aplicação.
 */
function limparDados() {
    // 1. Limpa o valor do input
    document.getElementById('cepInput').value = '';
    
    // 2. Reseta a tabela de CEP para o estado inicial
    document.getElementById('resultadosTabela').innerHTML = `
        <tr>
            <td>1</td> <td>-</td> <td>-</td> <td>-</td> <td>-</td> <td>-</td> <td>-</td>
        </tr>`;
    
    // 3. Esconde e limpa o widget de clima atual
    document.getElementById('weather-current').style.display = 'none';
    document.getElementById('weather-current').innerHTML = '';
    
    // 4. Esconde e limpa a seção de previsão
    document.getElementById('forecast-section').style.display = 'none';
    document.getElementById('forecast-container').innerHTML = '';

    // 5. Reseta o background para a imagem padrão
    document.body.className = 'bg-default';

    // 6. Para os 'setInterval' que estão rodando (IMPORTANTE)
    if (clockInterval) {
        clearInterval(clockInterval);
    }
    if (weatherRefreshInterval) {
        clearInterval(weatherRefreshInterval);
    }

    // 7. Limpa as variáveis de estado global
    currentCityTimezoneOffset = null;
    lastSearchedCity = null;
    lastSearchedUF = null;
    lastSearchedLat = null;
    lastSearchedLon = null;
}

/**
 * Função: consultarTudo
 * Orquestra toda a busca de dados (CEP e Clima).
 */
async function consultarTudo() {
    var cep = document.getElementById('cepInput').value;
    
    // 1. Validação simples do CEP
    if (!validarCEP(cep)) {
        alert('Por favor, insira um CEP válido de 8 dígitos.');
        return; // Para a execução
    }

    try {
        // --- Etapa 1: Buscar Dados do CEP ---
        const dadosCep = await buscarDadosViaCEP(cep);
        atualizarTabelaCEP(dadosCep); // Atualiza a tabela HTML

        // --- Etapa 2: Armazenar dados do CEP para buscar o Clima ---
        // Pegamos a cidade e UF retornadas pelo ViaCEP
        lastSearchedCity = dadosCep.getElementsByTagName('localidade')[0].textContent;
        lastSearchedUF = dadosCep.getElementsByTagName('uf')[0].textContent;
        
        // --- Etapa 3: Buscar Dados do Clima ---
        const dadosClimaAtual = await buscarClimaAtual(lastSearchedCity, lastSearchedUF);
        exibirClimaAtual(dadosClimaAtual); // Atualiza o widget de clima
        
        // --- Etapa 4: Atualizar Fundo ---
        atualizarBackground(dadosClimaAtual.weather[0].main); // Ex: 'Clouds', 'Rain', 'Clear'

        // --- Etapa 5: Armazenar Coordenadas (Lat/Lon) ---
        // Usamos Lat/Lon para a previsão de 5 dias (é mais preciso)
        lastSearchedLat = dadosClimaAtual.coord.lat;
        lastSearchedLon = dadosClimaAtual.coord.lon;

        // --- Etapa 6: Buscar Previsão 5 Dias ---
        const dadosPrevisao = await buscarPrevisao5Dias(lastSearchedLat, lastSearchedLon);
        exibirPrevisao(dadosPrevisao.list); // Atualiza os cards de previsão

        // --- Etapa 7: Iniciar Atualização Automática ---
        startWeatherRefresh(); // Inicia o timer de 10 minutos

    } catch (error) {
        // Se qualquer 'await' falhar (ex: CEP não encontrado, API offline)
        console.error(error);
        alert(error.message); // Mostra o erro para o usuário
        limparDados(); // Limpa a tela se deu erro
    }
}


// --- FUNÇÕES DE BUSCA (API) ---

/**
 * Função: buscarDadosViaCEP
 * Busca os dados do CEP na API ViaCEP (retorna XML).
 */
async function buscarDadosViaCEP(cep) {
    let response = await fetch(`https://viacep.com.br/ws/${cep}/xml/`);
    if (!response.ok) throw new Error('Falha ao buscar CEP.');
    
    let data = await response.text(); // Pega o XML como texto
    let parser = new DOMParser(); // Cria um "leitor" de XML
    let xml = parser.parseFromString(data, 'application/xml'); // Converte texto em XML
    
    // Verifica se o ViaCEP retornou uma tag <erro>
    if (xml.getElementsByTagName('erro').length > 0) {
        throw new Error('CEP não encontrado.');
    }
    return xml;
}

/**
 * Função: buscarClimaAtual
 * Busca o clima atual na API OpenWeatherMap (retorna JSON).
 */
async function buscarClimaAtual(cidade, uf) {
    const url = `https://api.openweathermap.org/data/2.5/weather?q=${cidade},${uf},BR&appid=${OPENWEATHER_API_KEY}&units=metric&lang=pt_br`;
    const response = await fetch(url);
    if (!response.ok) throw new Error('Não foi possível encontrar o clima para esta cidade.');
    return await response.json(); // Retorna o JSON convertido em objeto
}

/**
 * Função: buscarPrevisao5Dias
 * Busca a previsão para 5 dias (retorna JSON).
 */
async function buscarPrevisao5Dias(lat, lon) {
    const url = `https://api.openweathermap.org/data/2.5/forecast?lat=${lat}&lon=${lon}&appid=${OPENWEATHER_API_KEY}&units=metric&lang=pt_br`;
    const response = await fetch(url);
    if (!response.ok) throw new Error('Não foi possível buscar a previsão do tempo.');
    return await response.json();
}


// --- FUNÇÕES DE EXIBIÇÃO (Manipulação de DOM) ---

/**
 * Função: validarCEP
 * Validação simples usando Regex (Expressão Regular).
 * Testa se o 'cep' contém exatamente 8 dígitos numéricos.
 */
function validarCEP(cep) {
    return /^[0-9]{8}$/.test(cep);
}

/**
 * Função: atualizarTabelaCEP
 * Recebe o XML do ViaCEP e atualiza o HTML da tabela.
 */
function atualizarTabelaCEP(xml) {
    // Extrai os dados do XML usando getElementsByTagName
    let cep = xml.getElementsByTagName('cep')[0].textContent;
    let logradouro = xml.getElementsByTagName('logradouro')[0].textContent || '-';
    let bairro = xml.getElementsByTagName('bairro')[0].textContent || '-';
    let localidade = xml.getElementsByTagName('localidade')[0].textContent;
    let uf = xml.getElementsByTagName('uf')[0].textContent;
    let ddd = xml.getElementsByTagName('ddd')[0].textContent;

    // Substitui o conteúdo do <tbody> da tabela
    document.getElementById('resultadosTabela').innerHTML = `
        <tr>
            <td>1</td>
            <td>${cep}</td>
            <td>${logradouro}</td>
            <td>${bairro}</td>
            <td>${localidade}</td>
            <td>${uf}</td>
            <td>${ddd}</td>
        </tr>`;
}


/**
 * Função: exibirClimaAtual
 * Recebe o JSON do clima atual e atualiza o widget de clima.
 */
function exibirClimaAtual(data) {
    const container = document.getElementById('weather-current');
    
    // Extrai os dados do JSON
    const temp = Math.round(data.main.temp); // Arredonda a temperatura
    const feels_like = Math.round(data.main.feels_like);
    const description = data.weather[0].description;
    const icon = data.weather[0].icon; // Código do ícone (ex: "01d")
    
    // Armazena o fuso horário (em segundos) na variável global
    currentCityTimezoneOffset = data.timezone; 

    // Atualiza o HTML do widget
    container.innerHTML = `
        <img src="https://openweathermap.org/img/wn/${icon}@2x.png" alt="${description}">
        <div>
            <span id="weather-time">--:--</span> <strong>${temp}°C</strong>
            <span class="description">${description}</span>
            <span class="feels-like">Sensação: ${feels_like}°C</span>
        </div>
    `;
    container.style.display = 'flex'; // Torna o widget visível

    // Inicia (ou reinicia) o relógio local
    startClock(); 
}

/**
 * Função: atualizarBackground
 * Recebe a condição principal do clima (ex: "Clouds") e muda a classe do <body>.
 */
function atualizarBackground(weatherMain) {
    const body = document.body;
    body.className = ''; // Limpa todas as classes de fundo anteriores

    // Adiciona a classe CSS correta
    switch (weatherMain) {
        case 'Clear': 
            body.classList.add('bg-sunny'); 
            break;
        case 'Clouds': 
            body.classList.add('bg-cloudy'); 
            break;
        case 'Rain':
        case 'Drizzle':
        case 'Thunderstorm': 
            body.classList.add('bg-rainy'); 
            break;
        default: // (Mist, Snow, Fog, etc.)
            body.classList.add('bg-default');
    }
}

/**
 * Função: exibirPrevisao
 * Recebe a lista de previsões (array) e cria os cards.
 */
function exibirPrevisao(forecastList) {
    const container = document.getElementById('forecast-container');
    const section = document.getElementById('forecast-section');
    container.innerHTML = ''; // Limpa previsões antigas

    // A API retorna dados a cada 3 horas.
    // Filtramos para pegar apenas um por dia (o registro das 12:00).
    const dailyForecasts = forecastList.filter(item => {
        return item.dt_txt.includes("12:00:00");
    });
    
    // Se a lista estiver vazia (ex: consulta à noite, já passou das 12:00)
    // Usamos uma lógica para pegar o primeiro registro de cada dia.
    if (dailyForecasts.length === 0) {
        const seenDays = {}; // Objeto para rastrear dias já adicionados
        forecastList.forEach(item => {
            const day = item.dt_txt.split(' ')[0]; // Pega só a data (ex: "2025-10-23")
            if (!seenDays[day]) { // Se ainda não vimos esse dia
                dailyForecasts.push(item); // Adiciona
                seenDays[day] = true; // Marca como visto
            }
        });
    }

    // Cria o HTML para cada card de previsão
    for (const day of dailyForecasts) {
        const date = new Date(day.dt * 1000); // Converte timestamp em data
        const dayName = date.toLocaleDateString('pt-BR', { weekday: 'short' }); // ex: "seg."
        const icon = day.weather[0].icon;
        const temp = Math.round(day.main.temp);

        // Cria o HTML do card
        const cardHtml = `
            <div class="forecast-card">
                <strong>${dayName}</strong>
                <img src="https://openweathermap.org/img/wn/${icon}@2x.png" alt="clima">
                <span>${temp}°C</span>
            </div>
        `;
        container.innerHTML += cardHtml; // Adiciona o card ao container
    }

    section.style.display = 'block'; // Mostra a seção de previsão
}

// --- FUNÇÕES DE ATUALIZAÇÃO AUTOMÁTICA (Relógio e Refresh) ---

/**
 * Função: startClock
 * Inicia o 'setInterval' para o relógio local. Roda a cada 1 segundo.
 */
function startClock() {
    // Se já houver um relógio rodando, limpa ele (evita múltiplos intervalos)
    if (clockInterval) {
        clearInterval(clockInterval);
    }
    
    updateClock(); // Roda a função 1x imediatamente (não espera 1 segundo)
    
    // Define o intervalo para rodar 'updateClock' a cada 1000ms (1 segundo)
    clockInterval = setInterval(updateClock, 1000); 
}

/**
 * Função: updateClock
 * Calcula e exibe a hora local da cidade pesquisada.
 */
function updateClock() {
    // Se não temos um fuso horário armazenado, não faz nada
    if (currentCityTimezoneOffset === null) return;

    // 1. Pega a data/hora ATUAL do navegador do usuário
    const now = new Date();
    // 2. Calcula a hora UTC (Horário Universal) em milissegundos
    //    getTime() é UTC, mas getTimezoneOffset() é a diferença LOCAL.
    //    (now.getTimezoneOffset() * 60000) = diferença local em milissegundos
    const utc_ms = now.getTime() + (now.getTimezoneOffset() * 60000);
    
    // 3. Adiciona o fuso horário da CIDADE (vem da API, em segundos)
    const city_ms = utc_ms + (currentCityTimezoneOffset * 1000);
    
    // 4. Cria o objeto Date final com a hora local da cidade
    const city_time = new Date(city_ms);
    
    // 5. Formata a hora para "HH:MM" (formato brasileiro)
    const displayTime = city_time.toLocaleTimeString('pt-BR', {
        hour: '2-digit',
        minute: '2-digit'
    });
    
    // 6. Atualiza o elemento HTML do relógio
    const timeElement = document.getElementById('weather-time');
    if (timeElement) { // Verifica se o elemento ainda existe
        timeElement.textContent = displayTime;
    }
}

/**
 * Função: startWeatherRefresh
 * Inicia o 'setInterval' para atualizar os dados do clima. Roda a cada 10 minutos.
 */
function startWeatherRefresh() {
    // Limpa qualquer timer anterior
    if (weatherRefreshInterval) {
        clearInterval(weatherRefreshInterval);
    }
    
    // Define o intervalo para rodar 'refreshWeatherData' a cada 10 minutos
    // 10 minutos * 60 segundos * 1000 milissegundos = 600000
    weatherRefreshInterval = setInterval(refreshWeatherData, 600000);
}

/**
 * Função: refreshWeatherData
 * Busca silenciosamente (sem 'alert') os novos dados do clima.
 */
async function refreshWeatherData() {
    // Só atualiza se tivermos dados de uma pesquisa anterior
    if (!lastSearchedCity || !lastSearchedUF || lastSearchedLat === null || lastSearchedLon === null) {
        return; // Para a execução se não houver dados
    }
    
    try {
        console.log("Atualizando dados do clima automaticamente...");
        
        // 1. Re-busca o clima atual
        const dadosClimaAtual = await buscarClimaAtual(lastSearchedCity, lastSearchedUF);
        exibirClimaAtual(dadosClimaAtual); // Isso também reinicia o relógio
        
        // 2. Re-atualiza o background
        atualizarBackground(dadosClimaAtual.weather[0].main);
        
        // 3. Re-busca a previsão
        const dadosPrevisao = await buscarPrevisao5Dias(lastSearchedLat, lastSearchedLon);
        exibirPrevisao(dadosPrevisao.list);
        
    } catch (error) {
        // Se a atualização falhar (ex: sem internet),
        // apenas logamos no console, não incomodamos o usuário com um alerta.
        console.error("Erro ao auto-atualizar clima:", error);
    }
}