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

- São 10 tentativas por endereço e login e 100 por login, a cada 15 minutos. Entrar com sucesso zera a contagem.
- A contagem fica na memória, sem dependência nova. Ela zera quando a API reinicia e não é dividida entre instâncias.

## Banco

- `DB_URL` permite usar qualquer MongoDB. Sem ela, vale o endereço do Atlas montado com as variáveis antigas.

## Testes

- O `mongodb-memory-server` é a única dependência nova, só de desenvolvimento.
