content = open('apps/web/src/config/admin-navigation.js').read()
new_group = """  {
    title: 'Listening',
    items: [
      { href: '/admin/listening-builder', label: 'Builder', crumb: 'Listening builder', icon: PenTool },
      { href: '/admin/listening-assembler', label: 'Assembler', crumb: 'Listening assembler', icon: LayoutTemplate },
    ],
  },
"""
content = content.replace("  {\n    title: 'Writing',", new_group + "  {\n    title: 'Writing',")
open('apps/web/src/config/admin-navigation.js', 'w').write(content)
