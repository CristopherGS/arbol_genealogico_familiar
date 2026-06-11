const CARD_WIDTH = 2.6
const COUPLE_GAP = 0.55
const SIBLING_GAP = 1.1
const GROUP_GAP = 2.0
const LEVEL_HEIGHT = 5.7
const ROOT_Y = 8

export function computeLayout(people, unions = []) {
  const peopleById = new Map(people.map((person) => [person.id, person]))
  const orderIndex = new Map(people.map((person, index) => [person.id, index]))

  const partnersByPerson = new Map()
  for (const union of unions) {
    if (!union.partners || union.partners.length !== 2) continue
    const [a, b] = union.partners
    if (!partnersByPerson.has(a)) partnersByPerson.set(a, [])
    if (!partnersByPerson.has(b)) partnersByPerson.set(b, [])
    partnersByPerson.get(a).push(b)
    partnersByPerson.get(b).push(a)
  }

  const childrenByCouple = new Map()
  const childrenBySoloParent = new Map()
  for (const person of people) {
    if (!person.parents?.length) continue
    if (person.parents.length === 1) {
      const key = person.parents[0]
      if (!childrenBySoloParent.has(key)) childrenBySoloParent.set(key, [])
      childrenBySoloParent.get(key).push(person)
    } else {
      const key = person.parents.slice().sort().join('|')
      if (!childrenByCouple.has(key)) childrenByCouple.set(key, [])
      childrenByCouple.get(key).push(person)
    }
  }
  for (const list of [...childrenByCouple.values(), ...childrenBySoloParent.values()]) {
    list.sort((a, b) => orderIndex.get(a.id) - orderIndex.get(b.id))
  }

  const visited = new Set()

  function buildNode(personId) {
    if (visited.has(personId)) return null
    const person = peopleById.get(personId)
    if (!person) return null
    visited.add(personId)

    const partners = partnersByPerson.get(personId) || []
    const spouseGroups = []
    for (const partnerId of partners) {
      const partnerIsNew = !visited.has(partnerId)
      if (partnerIsNew) visited.add(partnerId)
      const coupleKey = [personId, partnerId].sort().join('|')
      const kids = (childrenByCouple.get(coupleKey) || [])
        .map((child) => buildNode(child.id))
        .filter(Boolean)
      spouseGroups.push({
        partner: partnerIsNew ? peopleById.get(partnerId) : null,
        children: kids,
      })
    }

    const soloKids = (childrenBySoloParent.get(personId) || [])
      .map((child) => buildNode(child.id))
      .filter(Boolean)
    if (soloKids.length) {
      spouseGroups.push({ partner: null, children: soloKids })
    }

    return { person, spouses: spouseGroups }
  }

  function computeWidth(node) {
    const partnerCount = node.spouses.filter((group) => group.partner).length
    const cardCount = 1 + partnerCount
    const selfBlock = cardCount * CARD_WIDTH + Math.max(0, cardCount - 1) * COUPLE_GAP

    const childGroupWidths = []
    for (const group of node.spouses) {
      if (!group.children.length) {
        childGroupWidths.push(0)
        continue
      }
      let width = 0
      for (const child of group.children) {
        width += computeWidth(child)
      }
      width += Math.max(0, group.children.length - 1) * SIBLING_GAP
      childGroupWidths.push(width)
    }

    const groupsWithChildren = childGroupWidths.filter((width) => width > 0)
    const childrenBlock =
      groupsWithChildren.reduce((sum, width) => sum + width, 0) +
      Math.max(0, groupsWithChildren.length - 1) * GROUP_GAP

    node.childGroupWidths = childGroupWidths
    node.selfBlock = selfBlock
    node.childrenBlock = childrenBlock
    node.subtreeWidth = Math.max(selfBlock, childrenBlock)
    return node.subtreeWidth
  }

  function placeNode(node, centerX, generation, positions, couplePositions) {
    const partners = node.spouses.filter((group) => group.partner).map((group) => group.partner)
    const cardCount = 1 + partners.length
    const selfBlock = node.selfBlock
    const startX = centerX - selfBlock / 2 + CARD_WIDTH / 2
    const y = ROOT_Y - generation * LEVEL_HEIGHT

    positions.set(node.person.id, [startX, y, 0])
    const partnerXs = []
    for (let i = 0; i < partners.length; i++) {
      const partnerX = startX + (i + 1) * (CARD_WIDTH + COUPLE_GAP)
      positions.set(partners[i].id, [partnerX, y, 0])
      partnerXs.push(partnerX)
    }

    // Place children grouped by spouse
    let groupCursor = centerX - node.childrenBlock / 2
    let spouseIndex = 0
    for (const group of node.spouses) {
      const groupWidth = node.childGroupWidths[spouseIndex]
      spouseIndex++
      if (!group.children.length) continue

      // Record couple midpoint for connection routing
      const partnerX = group.partner
        ? positions.get(group.partner.id)[0]
        : null
      const midX = partnerX != null ? (startX + partnerX) / 2 : startX
      couplePositions.set(group, { midX, y })

      let childCursor = groupCursor
      for (const child of group.children) {
        placeNode(child, childCursor + child.subtreeWidth / 2, generation + 1, positions, couplePositions)
        childCursor += child.subtreeWidth + SIBLING_GAP
      }
      groupCursor += groupWidth + GROUP_GAP
    }
  }

  const candidates = people
    .filter((person) => !person.parents?.length)
    .sort((a, b) => {
      const genA = a.generation ?? 99
      const genB = b.generation ?? 99
      if (genA !== genB) return genA - genB
      return orderIndex.get(a.id) - orderIndex.get(b.id)
    })

  const trees = []
  for (const candidate of candidates) {
    if (visited.has(candidate.id)) continue
    const tree = buildNode(candidate.id)
    if (tree) trees.push(tree)
  }

  for (const tree of trees) computeWidth(tree)

  const positions = new Map()
  const couplePositions = new Map()
  const totalWidth =
    trees.reduce((sum, tree) => sum + tree.subtreeWidth, 0) +
    Math.max(0, trees.length - 1) * GROUP_GAP * 2
  let cursor = -totalWidth / 2
  for (const tree of trees) {
    placeNode(tree, cursor + tree.subtreeWidth / 2, 0, positions, couplePositions)
    cursor += tree.subtreeWidth + GROUP_GAP * 2
  }

  return positions
}

export function buildEdges(people, unions) {
  const edges = []
  for (const person of people) {
    if (!person.parents?.length) continue
    for (const parentId of person.parents) {
      edges.push({ from: parentId, to: person.id, type: 'parent' })
    }
  }
  for (const union of unions || []) {
    if (union.partners?.length === 2) {
      edges.push({ from: union.partners[0], to: union.partners[1], type: 'union' })
    }
  }
  return edges
}

export const LAYOUT_CONSTANTS = {
  CARD_WIDTH,
  COUPLE_GAP,
  SIBLING_GAP,
  GROUP_GAP,
  LEVEL_HEIGHT,
  ROOT_Y,
}
