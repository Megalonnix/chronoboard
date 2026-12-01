/* Configuração da conexão pública com o Supabase */
(function (global) {
  const CB = (global.ChronoBoard = global.ChronoBoard || {});

  CB.cloudConfig = {
    // 1. Cole aqui a Project URL do seu painel Supabase (ex: "https://xxxxxxxxxxxx.supabase.co")
    SUPABASE_URL: "https://ahlufelqocsytonhoawa.supabase.co/",

    // 2. Cole aqui a sua Publishable key (ou chave anon/public).
    // ATENÇÃO: NUNCA coloque a Secret key / service_role aqui!
    SUPABASE_ANON_KEY: "sb_publishable_9D_ZiMWNH9a_q-xa0fOeWQ_2lg6hNXX",

    // 3. Onde guardar apenas o token da sessão de login:
    //    "local"   -> mantém você logado no celular/PC mesmo se fechar o navegador (recomendado)
    //    "session" -> pede e-mail e senha novamente toda vez que fechar a aba
    // Obs.: Suas tarefas, projetos e checklists NUNCA ficam em localStorage (ficam só no Supabase).
    AUTH_STORAGE_MODE: "local",
  };
})(window);