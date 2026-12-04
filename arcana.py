"""Registry of arcana with artwork, meaning, and playable animations."""
from pathlib import Path

ARCANA = {
    'wheel-of-fortune': {
        'id': 'wheel-of-fortune', 'name': 'Колесо Фортуны', 'number': 10,
        'image': 'images/wheel-demo/rws-wheel-1909.jpeg',
        'animation_key': 'wheel-of-fortune', 'animation_ready': True,
        'short': 'Цикличность событий, перемены, неожиданные возможности, поворот обстоятельств.',
        'interpretation': (
            'Колесо Фортуны напоминает о цикличности событий: привычный порядок может измениться, '
            'а обстоятельства — открыть неожиданный путь. Не всё зависит от нашего контроля, '
            'но мы можем выбирать, как реагировать на происходящее. '
            'Присмотрись к новым возможностям, будь гибкой или гибким и не торопись считать '
            'временные трудности окончательным результатом. '
            'Эта карта не гарантирует успеха, богатства или выигрыша. Монеты и 777 в мультфильме '
            'служат художественной метафорой неожиданного шанса, а не финансовым прогнозом.'
        ),
        'final_phrase': 'Удача любит смелых.',
        'roman': 'X',
    },
    'tower': {
        'id': 'tower', 'name': 'Башня', 'number': 16, 'roman': 'XVI',
        'image': 'images/tower/rws-tower-1909.jpeg',
        'animation_key': 'tower', 'animation_ready': True, 'duration': 25,
        'short': 'Внезапные перемены, разрушение старых устоев, освобождение от иллюзий.',
        'interpretation': (
            'Башня символизирует неожиданные перемены, способные нарушить привычный порядок вещей. '
            'Она связана с разрушением устаревших убеждений, иллюзий и структур, которые больше не дают человеку развиваться.\n\n'
            'Подобные изменения могут восприниматься как неприятные или пугающие, особенно когда происходят внезапно. '
            'Однако разрушение старого иногда освобождает пространство для новых возможностей и позволяет взглянуть на происходящее иначе.\n\n'
            'Эта карта предлагает задуматься о том, за что человек продолжает держаться по привычке, '
            'и о том, что можно построить заново на более прочной основе.\n\n'
            'Башня не означает, что обязательно произойдёт катастрофа или какое-либо несчастье. '
            'Её значение следует воспринимать символически.'
        ),
        'final_phrase': 'Не бойся начать заново.',
    },
}
SHARED_ANIMATION = ('js/wheel-ascii.js', 'js/wheel-demo.js', 'js/wheel-bubble.js',
                    'js/wheel-common.js', 'css/wheel-demo.css')
ANIMATION_RESOURCES = {
    'wheel-of-fortune': ('js/wheel-story.js', *SHARED_ANIMATION),
    'tower': ('js/tower-story.js', 'js/tower-world.js', 'js/tower-glass.js', 'js/tower-garden.js', *SHARED_ANIMATION),
}


def ready_arcana(static_folder):
    root = Path(static_folder)
    return [card for card in ARCANA.values() if card['animation_ready']
            and card['animation_key'] in ANIMATION_RESOURCES
            and all((root / resource).is_file() for resource in
                    (card['image'], *ANIMATION_RESOURCES[card['animation_key']]))]
