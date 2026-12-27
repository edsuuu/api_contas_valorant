# Decisões

## Dono da conta

- O campo `dono_conta` é o apelido mostrado na tela, não a pessoa que cadastrou. Por isso a conta ganhou o campo `owner`, com o `_id` do usuário.
- Nenhum documento existente foi alterado. Conta sem `owner` aparece só para o administrador, e a atribuição é feita no banco, como explica o README.
- Conta de outra pessoa responde 404, igual a conta que não existe.
- Apagar um usuário não apaga as contas dele. Elas continuam visíveis para o administrador.

## Edição

- Cada rota tem a lista de campos que aceita. O resto do pedido é ignorado.
- Só os campos que mudaram são validados. Assim, um cadastro antigo com valor fora do limite atual continua editável nos outros campos.
- O próprio perfil aceita troca de senha, porque a tela envia esse campo. A edição pelo administrador não aceita, como já decidido na tela.

## Limite de tentativas de login

- São 10 tentativas por endereço e login, 100 por login e 100 por endereço, a cada 15 minutos. Entrar com sucesso zera as duas primeiras, não a do endereço: senão, uma conta válida serviria para liberar o próprio endereço.
- Em IPv6, os limites por endereço contam por rede (/64).
- O limite por endereço conta também os logins certos. O número 100 deixa folga para várias pessoas na mesma internet e equivale a esgotar as 10 tentativas em 10 logins.
- Cada contagem guarda no máximo 50.000 chaves. No pior caso medido, com logins de 255 caracteres, isso ocupa 28 MB. Um endereço sozinho cria no máximo 100 chaves por janela, então não enche o mapa.
- Com o mapa cheio, sai só o que já venceu. Se ainda faltar espaço, chave nova é recusada e quem já está no mapa continua valendo. Descartar a mais antiga apagaria uma contagem antes da hora e enfraqueceria o limite. O custo é que, nessa situação rara, quem ainda não tentou entrar espera até 15 minutos.
- A contagem fica na memória, sem dependência nova. Ela zera quando a API reinicia e não é dividida entre instâncias.

## Banco

- `DB_URL` permite usar qualquer MongoDB. Sem ela, vale o endereço do Atlas montado com as variáveis antigas.

## Testes

- O `mongodb-memory-server` é a única dependência nova, só de desenvolvimento.
