const data = [1, [2, 3], [4, [5, 6]], 7]

function findMax(item) {
  let max = -Infinity

  for (const i of item) {
    if (Array.isArray(i)) {
      // Recursive case: if i is an array, find max in that array
      const subMax = findMax(i)
      max = Math.max(max, subMax)
    } else {
      // Base case: if i is a number, compare with current max
      max = Math.max(max, i)
    }
  }
  return max
}

findMax(data)