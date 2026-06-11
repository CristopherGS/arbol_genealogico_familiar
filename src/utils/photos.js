const IMAGE_EXTENSIONS = ['jpg', 'jpeg', 'png', 'webp']

export function slugify(value = '') {
  return value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
}

export function getInitials(person) {
  return `${person.name?.[0] || ''}${person.surname?.[0] || ''}`.toUpperCase()
}

export function getPhotoCandidates(person) {
  if (!person) return []

  const fullName = `${person.name || ''} ${person.surname || ''}`.trim()
  const bases = [
    person.id,
    slugify(fullName),
    fullName,
  ].filter(Boolean)

  const candidates = []
  if (Array.isArray(person.photos)) candidates.push(...person.photos)
  if (person.photo) candidates.push(person.photo)

  for (const base of [...new Set(bases)]) {
    for (const extension of IMAGE_EXTENSIONS) {
      candidates.push(`/photos/${base}.${extension}`)
    }
  }

  return [...new Set(candidates)]
}
