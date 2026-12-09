# SYSTEM OS — Component Library

Toda nossa UI é escrita em HTML e Vanilla CSS usando nomenclaturas e prefixos para evitar conflito.

## Drawers (`.drawer`)
Painéis laterais que deslizam para o centro (no mobile) ou pela direita. 
- Utilizam `id="drawer-X"` e são sobrepostos por um `.overlay`.
- O `drawer-execution` tem configurações exclusivas `.drawer-wide`.

## Banners / Status Cards
Para feedback imediato:
- `.exec-banner-finished`: Alerta amarelo/warning.
- `.exec-banner-completed`: Sucesso absoluto, verde ou primário.

## Form Elements (`.exec-segmented`)
Segmented controls substituem checkboxes antigos.
```html
<div class="exec-segmented">
  <label><input type="radio" name="x"><div class="exec-segmented-btn opt-yes">Sim</div></label>
  <label><input type="radio" name="y"><div class="exec-segmented-btn opt-no">Não</div></label>
</div>
```

## Cartões (`.exec-card`)
Áreas brancas limpas com cantos arredondados, margens grandes e box-shadow ultra suave para separar blocos de informação na mesma aba.

## Cronômetro (`.exec-stopwatch-hero`)
Um card focado, com tipografia *monospace* para rodar o tempo dinamicamente e letras chamativas.
