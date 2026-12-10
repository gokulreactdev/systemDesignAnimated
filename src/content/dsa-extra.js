/* Beginner-friendly explainer content for the data structures and algorithms lessons.
   Plain strings only. Keys match the lesson ids in src/lessons/dsa.js. */

export default {
  'big-o': {
    tldr: 'Big-O describes how the number of steps an algorithm takes grows as its input grows, which tells you whether a solution will still be fast on large data.',
    analogy: 'Handing a flyer to every person in a line takes time in step with the length of the line: O(n). Having every pair of people in that line shake hands grows much faster: O(n²).',
    ideas: [
      { t: 'Count steps, not seconds', d: 'Big-O measures how work grows with the input size n. It ignores how fast your computer is and any small fixed costs.' },
      { t: 'Drop constants and small terms', d: '3n + 20 is O(n), and n² + n is O(n²). At large n only the fastest-growing term matters.' },
      { t: 'Halving gives log n', d: 'If each step cuts the remaining work in half, as in binary search, the step count grows like log n: about 20 steps for a million items.' },
      { t: 'The shape wins at scale', d: 'For tiny inputs every class looks fine. Past a few thousand items, the gap between O(n log n) and O(n²) becomes seconds versus hours.' }
    ],
    read: [
      { c: 'slate', t: 'Slate blue line: O(1), flat no matter how big n gets' },
      { c: 'gold', t: 'Gold line: O(n), a straight line that grows with n' },
      { c: 'red', t: 'Red line: O(n²), which leaves the top of the chart around n = 16' },
      { c: 'ink', t: 'Ink line (white in dark mode): O(2ⁿ), which leaves the chart around n = 8' },
      { c: 'muted', t: 'Dashed vertical line: the n you picked on the slider. The teal and purple curves are O(log n) and O(n log n).' }
    ],
    walk: [
      'This lesson has no Play button: you drive it with the Input size n slider.',
      'At the start n is 16, and a dashed line marks n = 16 on the chart with a dot on each curve that still fits.',
      'The side panel lists how many steps each class needs for that n, and how long that takes at 100 million steps a second.',
      'Drag the slider right. Past n = 32 the dashed line leaves the chart, but the side panel keeps counting.',
      'At the far right n is one million: O(n log n) still finishes in a fraction of a second, O(n²) takes hours, and O(2ⁿ) takes longer than the age of the universe.'
    ],
    try: [
      'Drag n down to 1 or 2. Every class needs only a handful of steps, which is why tiny tests cannot tell a fast algorithm from a slow one.',
      'Set n to 1,000 and compare the O(n²) and O(n log n) rows in the side panel: a million steps versus about ten thousand.',
      'Find the largest n where the O(2ⁿ) row still finishes in under a second. It is only about 25, which is why trying every subset only works on tiny inputs.'
    ],
    complexity: [
      ['Read a[i] or push onto a stack', 'O(1)'],
      ['Binary search', 'O(log n)'],
      ['One pass over the data', 'O(n)'],
      ['Merge sort', 'O(n log n)']
    ],
    pitfalls: [
      'Multiplying loops that are not nested. Two loops one after the other cost O(n + n) = O(n). Only a loop inside a loop multiplies.',
      'Using one letter for two inputs. Looping over arrays of sizes a and b is O(a + b), or O(a · b) if nested. Do not call both n.',
      'Missing hidden costs. list.pop(0), slicing, or "x in list" inside a loop is itself O(n), which can turn an O(n) loop into O(n²).'
    ],
    quiz: [
      { q: 'What is the Big-O of 5n + 100?', options: ['O(5n)', 'O(n)', 'O(100)', 'O(n + 100)'], a: 1, why: 'Drop constant factors and smaller terms, so only n remains.' },
      { q: 'A loop halves n each time until n reaches 1. How many steps does it take?', options: ['O(n)', 'O(n²)', 'O(log n)', 'O(1)'], a: 2, why: 'Repeated halving reaches 1 after about log₂ n steps.' },
      { q: 'With n = 100,000 and about 100 million steps per second, which will miss a 1 second limit?', options: ['O(n)', 'O(n log n)', 'O(log n)', 'O(n²)'], a: 3, why: 'n² is 10 billion steps, about 100 seconds; the others finish well under a second.' },
      { q: 'You loop over array A of size a, and inside that loop you loop over array B of size b. What is the cost?', options: ['O(a · b)', 'O(a + b)', 'O(n)', 'O(max(a, b))'], a: 0, why: 'For each of the a items the inner loop runs b times, so the counts multiply.' }
    ]
  },

  'two-pointers': {
    tldr: 'Two pointers walk inward from both ends of a sorted array and rule out one item per step, so finding a pair with a target sum takes one pass instead of checking every pair.',
    analogy: 'Picture paying an exact amount with two items from a price list sorted cheapest to priciest. If the cheapest plus the priciest is too little, the cheapest can never work, so you cross it off.',
    ideas: [
      { t: 'Sorted order is the key', d: 'Smallest on the left, largest on the right. That order is what lets one comparison rule an item out for good.' },
      { t: 'Too small: move L', d: 'If a[L] + a[R] is below the target, a[L] is too small even with the biggest partner left, so L moves right.' },
      { t: 'Too big: move R', d: 'If the sum is above the target, a[R] is too big even with the smallest partner left, so R moves left.' },
      { t: 'One pass', d: 'Each step removes one candidate, so there are at most n steps: O(n) instead of the O(n²) of checking every pair.' }
    ],
    read: [
      { c: 'red', t: 'Red raised blocks: the two items under L and R being added' },
      { c: 'red', t: 'Red L and R labels with dots in front: where each pointer is now' },
      { c: 'slate', t: 'Slate blue blocks: the pair that adds up to the target' },
      { c: 'muted', t: 'Dark, flattened blocks: items ruled out that can never be in the answer' }
    ],
    walk: [
      'L starts on 1 and R on 17. Their sum, 18, is below 19, so 1 goes dark and L moves right.',
      '3 + 17 = 20 is too big, so 17 goes dark and R moves left.',
      '3 + 14 and then 4 + 14 are too small, so L steps right twice.',
      '6 + 14 = 20 is too big, so R moves to 11. Then 6 + 11 = 17 is too small, so L moves to 8.',
      '8 + 11 = 19 matches the target. Both blocks turn slate blue: the answer is indices 4 and 5.'
    ],
    try: [
      'Set Target sum to 100. No pair reaches it, so L and R meet and every block goes dark.',
      'Type an unsorted list such as 9 2 7 4 1 into Sorted array. The lesson sorts it for you, because the method only works on sorted input.',
      'Press Random a few times and count the blocks that go dark before a match. It is never more than the array length.'
    ],
    complexity: [
      ['Find a pair (sorted input)', 'O(n)'],
      ['Extra memory', 'O(1)'],
      ['Check every pair instead', 'O(n²)'],
      ['Sort first if the input is unsorted', 'O(n log n)']
    ],
    pitfalls: [
      'Using it on unsorted data. The "too small, move L" logic only holds when the array is sorted, so sort first or use a hash map.',
      'Looping while L <= R. That lets an item pair with itself. Loop while L < R.',
      'Mixing up values and indices. If the question wants original indices, remember that sorting a copy moves items around.'
    ],
    quiz: [
      { q: 'a[L] + a[R] is smaller than the target. What should you do?', options: ['Move R left', 'Move L right', 'Move both', 'Stop: no pair exists'], a: 1, why: 'The sum needs to grow, and moving L right picks a bigger left item.' },
      { q: 'Why can a[L] be thrown away when the sum is too small?', options: ['It is a duplicate', 'L always moves on every step', 'Even its largest possible partner, a[R], is not enough', 'The target is smaller than a[L]'], a: 2, why: 'a[R] is the biggest item left, so any other partner would give an even smaller sum.' },
      { q: 'What is the time cost of the two-pointer pair search on n sorted items?', options: ['O(n)', 'O(n²)', 'O(log n)', 'O(n log n)'], a: 0, why: 'Each step removes one item, so the loop runs at most n times.' },
      { q: 'What must be true of the input for this pair search to work?', options: ['It has no duplicates', 'It has an even length', 'All values are positive', 'It is sorted'], a: 3, why: 'Ruling items out relies on the smallest being on the left and the largest on the right.' }
    ]
  },

  'sliding-window': {
    tldr: 'A sliding window keeps a stretch of the input between a left and a right edge and only ever moves them forward, so you can find the longest run without repeats in one pass.',
    analogy: 'Like reading through a slot cut in a card that you slide along a line of text: a new letter appears on the right, and when a letter repeats you slide the left side past its old copy.',
    ideas: [
      { t: 'Right edge grows', d: 'Every step, the right edge takes in one new character.' },
      { t: 'Left edge jumps', d: 'When the new character is already inside the window, the left edge jumps to just past its earlier copy, so the window has no repeats again.' },
      { t: 'Remember last positions', d: 'A dictionary called seen stores the last index of each character, so the repeat is found instantly instead of by scanning.' },
      { t: 'Edges only move forward', d: 'Neither edge ever moves back, so the whole scan is O(n) instead of checking every substring.' }
    ],
    read: [
      { c: 'gold', t: 'Gold raised block: the new character the right edge just read' },
      { c: 'gold', t: 'Gold glow on the floor: the current window, from left to right' },
      { c: 'red', t: 'Red block: the earlier copy of a repeated character' },
      { c: 'slate', t: 'Slate blue bar and "best =" label: the longest window found so far' },
      { c: 'muted', t: 'Dark, flattened blocks: characters left behind the left edge' }
    ],
    walk: [
      'The window starts empty. The right edge reads a, b and c, and the window grows to "abc", length 3: the new best.',
      'The next a already sits in the window at index 0. It flashes red and the left edge jumps to index 1.',
      'The next b and c do the same: each repeat pushes the left edge forward and the window stays at length 3.',
      'The two b characters at the end force two more jumps, shrinking the window to "cb" and then to just "b".',
      'At the end the best window, "abc" with length 3, shows in slate blue. Each character was read only once.'
    ],
    try: [
      'Type bbbbb in String. Every new b is a repeat, so the window never grows past 1.',
      'Type abba. When the last a arrives, its old copy is already outside the window, so the left edge stays put and the window becomes "ba".',
      'Type pwwkew and watch the left edge jump from index 0 straight to index 2, skipping past the first w in one move.'
    ],
    complexity: [
      ['Sliding window with a last-index map', 'O(n)'],
      ['Extra memory, k = distinct characters', 'O(k)'],
      ['Check every substring instead', 'O(n³)']
    ],
    pitfalls: [
      'Moving the left edge backward. In abba the old a sits before left, so only jump when seen[ch] >= left.',
      'Measuring the window as right - left. Both ends are included, so the length is right - left + 1.',
      'Using a window for sums when values can be negative. Growing the window no longer means a bigger sum; use prefix sums and a hash map instead.'
    ],
    quiz: [
      { q: 'What does the seen dictionary store?', options: ['The last index where each character appeared', 'How many times each character appeared', 'The current window as a string', 'The best length so far'], a: 0, why: 'Knowing the last index lets the left edge jump straight past a repeat.' },
      { q: 'The window runs from left = 2 to right = 5. How long is it?', options: ['3', '5', '4', '6'], a: 2, why: 'Both ends count, so the length is 5 - 2 + 1 = 4.' },
      { q: 'Why does the sliding window run in O(n)?', options: ['It uses a dictionary', 'Each edge only moves forward, at most n times', 'It skips half the string', 'It sorts the characters first'], a: 1, why: 'The two edges together move at most 2n times, which is O(n).' },
      { q: 'For "abcabcbb", what is the longest stretch without repeats?', options: ['"abcabc", length 6', '"abcb", length 4', '"bb", length 2', '"abc", length 3'], a: 3, why: 'Any stretch of 4 letters in this string contains a repeated letter.' }
    ]
  },

  'binary-search': {
    tldr: 'Binary search finds a value in a sorted array by checking the middle and throwing away the half that cannot hold it, so a million items take at most 20 checks.',
    analogy: 'Like finding a word in a paper dictionary: open near the middle, see whether your word comes before or after that page, and ignore the other half.',
    ideas: [
      { t: 'Needs sorted data', d: 'Only sorted order tells you which half the target must be in.' },
      { t: 'Check the middle', d: 'mid = (lo + hi) // 2. If a[mid] is the target, you are done.' },
      { t: 'Drop half each time', d: 'If a[mid] is too small, set lo = mid + 1. If it is too big, set hi = mid - 1. The range halves every step.' },
      { t: 'Empty range means absent', d: 'When lo passes hi no candidates remain, so the target is not in the array.' }
    ],
    read: [
      { c: 'gold', t: 'Gold raised block: a[mid], the middle item being checked' },
      { c: 'slate', t: 'Slate blue block: the target, found' },
      { c: 'slate', t: 'Faint slate blue patch on the floor: the range from lo to hi that could still hold the target' },
      { c: 'muted', t: 'Dark, flattened blocks: items that have been ruled out' },
      { c: 'red', t: 'Red lo, mid and hi labels: where each index points' }
    ],
    walk: [
      'The range covers all 10 items, from lo = 0 to hi = 9.',
      'Step 1: mid is index 4, value 16. 16 is less than 23, so indices 0 to 4 go dark and lo becomes 5.',
      'Step 2: mid is index 7, value 56. 56 is more than 23, so indices 7 to 9 go dark and hi becomes 6.',
      'Step 3: mid is index 5, value 23. It matches, and the block turns slate blue.',
      'Three checks were enough. A left-to-right scan could need up to 10.'
    ],
    try: [
      'Set Find to 50, which is not in the array. Watch lo and hi cross and the caption report that the range is empty.',
      'Put 16 numbers in the Array field and search for the largest. It never takes more than 5 checks.',
      'Type numbers out of order. The field sorts them and drops duplicates before searching, because binary search needs sorted input.'
    ],
    complexity: [
      ['Worst and average case', 'O(log n)'],
      ['Best case (target at the first mid)', 'O(1)'],
      ['Extra memory (loop version)', 'O(1)']
    ],
    pitfalls: [
      'Running it on unsorted data. It will not crash; it will quietly give wrong answers. Sort first or use another method.',
      'Off-by-one loops. With an inclusive range, loop while lo <= hi and move to mid + 1 or mid - 1. Setting lo = mid can loop forever.',
      'Overflow in (lo + hi) / 2 in languages with fixed-size integers. Write lo + (hi - lo) / 2 instead.'
    ],
    quiz: [
      { q: 'a[mid] is smaller than the target. What happens next?', options: ['hi = mid - 1', 'lo = mid + 1', 'lo = mid', 'Stop and return -1'], a: 1, why: 'Everything up to mid is too small, so the search continues just to the right of mid.' },
      { q: 'About how many checks does binary search need for 1,000,000 sorted items?', options: ['20', '1,000', '500,000', '1,000,000'], a: 0, why: 'Halving a million about 20 times leaves one item, since 2 to the 20th is about a million.' },
      { q: 'When does the search decide the target is missing?', options: ['When mid reaches the last index', 'After 10 steps', 'When lo becomes greater than hi', 'When a[mid] is 0'], a: 2, why: 'lo passing hi means the range of possible positions is empty.' },
      { q: 'Which input makes binary search give wrong answers?', options: ['An array with one item', 'A sorted array with negative numbers', 'A target larger than every item', 'An unsorted array'], a: 3, why: 'Without sorted order, one comparison cannot tell which half holds the target.' }
    ]
  },

  sorting: {
    tldr: 'Sorting puts items in order. Simple sorts compare items pair by pair and take O(n²) steps, while merge sort and quick sort split the work and take about O(n log n).',
    analogy: 'Sliding each new playing card into place in your hand is insertion sort. Splitting a big pile in two, sorting each half and then merging them is merge sort.',
    ideas: [
      { t: 'Simple sorts are O(n²)', d: 'Bubble, selection and insertion sort compare items pair by pair. Double the input and the work roughly quadruples.' },
      { t: 'Divide and conquer', d: 'Merge sort splits the array in half again and again, then merges the sorted halves. That is O(n log n) every time.' },
      { t: 'Quick sort uses a pivot', d: 'Pick a pivot, move smaller items to its left, and the pivot lands in its final place. Then sort each side the same way.' },
      { t: 'Stability', d: 'A stable sort keeps equal items in their original order. Merge, insertion and bubble sort are stable; quick and selection sort are not.' }
    ],
    read: [
      { c: 'red', t: 'Red, slightly raised bars: items being compared' },
      { c: 'gold', t: 'Gold, raised bars: items being moved or swapped' },
      { c: 'slate', t: 'Slate blue bars: items in their final place' },
      { c: 'ink', t: 'Glowing ink-coloured bar (white in dark mode): the pivot in quick sort' },
      { c: 'muted', t: 'Dark bars: outside the range being worked on in merge or quick sort. A faint slate patch sits under the active range.' }
    ],
    walk: [
      'Quick sort starts on the whole array. The last bar, 64, becomes the pivot.',
      'Each bar is compared with 64 in turn. Smaller ones are swapped into a zone on the left, marked by the i label.',
      'Only 82 is bigger, so 64 swaps into index 8 and turns slate blue: it is now in its final place.',
      'The left part, indices 0 to 7, is partitioned the same way with 19 as its pivot, while bars outside that range go dark.',
      'This repeats on smaller and smaller ranges until every bar is slate blue and the array is sorted.'
    ],
    try: [
      'Type 1 2 3 4 5 6 7 8 and pick Bubble sort: one pass with no swaps and it stops early. Then pick Quick sort: every pivot is the largest item, its worst case.',
      'Type about 30 numbers and compare the step count above the stage for Bubble sort and Merge sort. Bubble needs about three times as many, and the gap grows with n.',
      'Pick Merge sort and watch the dark bars: only the range being split or merged stays lit.'
    ],
    complexity: [
      ['Bubble, selection, insertion (worst)', 'O(n²)'],
      ['Merge sort (every case)', 'O(n log n)'],
      ['Quick sort (average)', 'O(n log n)'],
      ['Quick sort (worst)', 'O(n²)']
    ],
    pitfalls: [
      'Assuming quick sort is always fast. Using the last item as pivot on already sorted data gives O(n²); real libraries pick pivots more carefully.',
      'Forgetting memory. Merge sort needs O(n) extra space to merge, while quick sort and heap sort work in place.',
      'Writing your own sort in real code. Use the built-in sort, which is tested and fast; write your own to learn or when an interview asks.'
    ],
    quiz: [
      { q: 'Which sort runs in O(n log n) even in its worst case?', options: ['Quick sort', 'Bubble sort', 'Merge sort', 'Insertion sort'], a: 2, why: 'Merge sort always splits evenly and merges in O(n) per level, whatever the input.' },
      { q: 'In quick sort, what is true right after one partition step?', options: ['The whole array is sorted', 'The pivot is in its final position', 'The smallest item is at index 0', 'The pivot is at the end'], a: 1, why: 'Everything smaller is on its left and everything larger on its right, so the pivot never moves again.' },
      { q: 'Which sort is fastest on an array that is already almost sorted?', options: ['Insertion sort', 'Selection sort', 'Merge sort', 'Quick sort with the last item as pivot'], a: 0, why: 'Each item only shifts a little, so insertion sort does close to O(n) work.' },
      { q: 'What does it mean for a sort to be stable?', options: ['It never uses extra memory', 'It always takes the same time', 'It cannot crash on empty input', 'Equal items keep their original order'], a: 3, why: 'Stability is about ties: equal items come out in the order they went in.' }
    ]
  },

  'linked-list': {
    tldr: 'A linked list stores each value in a node that points to the next one. Reversing it in place means flipping each arrow while tracking three pointers.',
    analogy: 'Like a scavenger hunt where each clue says where the next one is. To reverse the hunt, you rewrite each clue to point back, but you must read where it pointed first.',
    ideas: [
      { t: 'Nodes and arrows', d: 'Each node holds a value and a next pointer. The last node points to None.' },
      { t: 'No indexes', d: 'To reach the k-th node you follow k arrows, so access is O(n). Inserting next to a node you already hold is O(1).' },
      { t: 'Three pointers', d: 'prev is the reversed part, curr is the node being flipped, and nxt saves the rest of the list before the flip.' },
      { t: 'Save before you flip', d: 'Once curr.next changes, the old next node is unreachable unless you saved it in nxt first.' }
    ],
    read: [
      { c: 'gold', t: 'Gold raised block and gold curr label: the node whose arrow is being flipped' },
      { c: 'slate', t: 'Slate blue block and prev label: the head of the part already reversed' },
      { c: 'muted', t: 'Darker block with a red nxt label: the saved rest of the list' },
      { c: 'red', t: 'Red curved arrows: next pointers that now point backward' },
      { c: 'muted', t: 'Grey straight arrows: next pointers not flipped yet' }
    ],
    walk: [
      'The list is 1 → 2 → 3 → 4 → 5 → None. prev starts as None and curr is on 1.',
      'nxt saves node 2, so the rest of the list is not lost.',
      '1.next is flipped to point back to None, and its arrow becomes a red curve.',
      'prev moves to 1 and curr moves to 2, and the same three moves repeat for each node.',
      'When curr reaches None, every arrow is flipped. prev is on 5, the new head: 5 → 4 → 3 → 2 → 1 → None.'
    ],
    try: [
      'Step through with the Next button and watch the order: nxt is always saved one step before the arrow flips.',
      'Enter a single value such as 7 in Node values. One flip to None and the list is its own reverse.',
      'Press Random for a list of 3 to 6 nodes. The number of flips always equals the number of nodes, which is why reversal is O(n).'
    ],
    complexity: [
      ['Reverse the list', 'O(n)'],
      ['Extra memory for the reversal', 'O(1)'],
      ['Reach the k-th node', 'O(n)'],
      ['Insert after a node you hold', 'O(1)']
    ],
    pitfalls: [
      'Flipping before saving. Write nxt = curr.next first, or the rest of the list is lost.',
      'Returning head at the end. After the loop the old head is the tail; the new head is prev.',
      'Forgetting the empty list. If head is None the loop never runs, and you should return None.'
    ],
    quiz: [
      { q: 'Why save curr.next in nxt before flipping?', options: ['To make the code faster', 'After the flip, the rest of the list would be unreachable', 'To count the nodes', 'Python requires it'], a: 1, why: 'The flip overwrites curr.next, which was the only link to the remaining nodes.' },
      { q: 'After the loop ends, which pointer is the new head?', options: ['curr', 'nxt', 'head', 'prev'], a: 3, why: 'curr is None by then, and prev sits on the old last node, which is now first.' },
      { q: 'How long does it take to reach the 50th node of a linked list?', options: ['O(1)', 'O(log n)', 'O(n): you follow the arrows one by one', 'O(n²)'], a: 2, why: 'There is no index arithmetic, so you walk from the head one node at a time.' },
      { q: 'How much extra memory does the in-place reversal use?', options: ['O(1)', 'O(n)', 'O(log n)', 'O(n²)'], a: 0, why: 'Only three pointers are needed, whatever the length of the list.' }
    ]
  },

  'stack-queue': {
    tldr: 'A stack hands back the newest item first (last in, first out) and a queue hands back the oldest first (first in, first out). Both add and remove in O(1).',
    analogy: 'A stack is a pile of plates: you take from the top. A queue is a line at a shop counter: whoever arrived first is served first.',
    ideas: [
      { t: 'Stacks are LIFO', d: 'push puts an item on top and pop takes the top one, so the last item in is the first out.' },
      { t: 'Queues are FIFO', d: 'Items join at the back and leave from the front, so the first item in is the first out.' },
      { t: 'Both are O(1)', d: 'Adding and removing only touch one end, so no other items have to move.' },
      { t: 'Where they appear', d: 'Stacks power undo, bracket matching and function calls. Queues power breadth-first search and waiting lines of tasks.' }
    ],
    read: [
      { c: 'gold', t: 'Gold glowing block: the item just added, on top of the stack or at the back of the queue' },
      { c: 'red', t: 'Red glowing block: the item about to be removed, the stack top or the queue front' },
      { c: 'red', t: 'Red top, front and back labels, and the red pop() and dequeue() results above the stage' },
      { c: 'muted', t: 'Glass walls hold the stack upright on the left; rails guide the queue on the right' }
    ],
    walk: [
      'push 4, push 7 and push 1 go to both. The stack piles them up; the queue lines them up from front to back.',
      'pop: the stack removes its top, 1, while the queue removes its front, 4.',
      'push 9 lands on top of the stack and at the back of the queue.',
      'The next pop returns 9 from the stack but 7 from the queue.',
      'The last pop returns 7 from the stack and 1 from the queue. The stack ends with just 4; the queue ends with just 9.'
    ],
    try: [
      'Set Operations to push 1, push 2, push 3, pop, pop, pop. The stack returns 3, 2, 1 and the queue returns 1, 2, 3.',
      'Start Operations with pop. Both are empty, so the caption explains that real code would raise an error here.',
      'Press Random and, before each pop, predict which value each side will hand back.'
    ],
    complexity: [
      ['push or pop (stack)', 'O(1)'],
      ['enqueue or dequeue (deque)', 'O(1)'],
      ['Peek at the top or front', 'O(1)'],
      ['Search for a value', 'O(n)']
    ],
    pitfalls: [
      'Using a plain array as a queue. shift() in JavaScript and list.pop(0) in Python can move every other item, which is O(n). Keep a head index in JavaScript, or use deque in Python and ArrayDeque in Java.',
      'Popping from an empty stack or queue. Check that it is not empty first.',
      'Mixing up the ends. Decide where items join and where they leave before you write code.'
    ],
    quiz: [
      { q: 'You push 1, 2, 3 onto a stack, then pop once. What comes out?', options: ['1', '2', '3', 'Nothing'], a: 2, why: '3 was added last, so it sits on top and leaves first.' },
      { q: 'You add 1, 2, 3 to a queue, then remove one item. What comes out?', options: ['1', '2', '3', 'Nothing'], a: 0, why: '1 arrived first, so it is at the front and leaves first.' },
      { q: 'Which of these uses a queue?', options: ['Undo in a text editor', 'Breadth-first search', 'Matching brackets', 'Tracking function calls'], a: 1, why: 'BFS visits nodes in the order it found them, which is first in, first out.' },
      { q: 'Why is removing from the front of a plain array (shift() in JavaScript, list.pop(0) in Python) a poor way to dequeue?', options: ['It removes the last item instead', 'It only works on numbers', 'It sorts the list first', 'It is O(n): every other item shifts left'], a: 3, why: 'Removing the front of a list moves all remaining items down one slot.' }
    ]
  },

  'hash-table': {
    tldr: 'A hash table turns each key into a bucket number with a hash function, so it can jump straight to where a key lives and find it in O(1) on average.',
    analogy: 'Like a coat check that hangs coats by the first letter of your name: staff go straight to the right hook instead of searching every coat. Two people with the same letter share a hook.',
    ideas: [
      { t: 'Hash, then mod', d: 'hash(key) % number of buckets gives a bucket number. The same key always lands in the same bucket.' },
      { t: 'Collisions are normal', d: 'Different keys can share a bucket. Here each bucket holds a short chain, and keys are compared along it.' },
      { t: 'Load factor', d: 'Load factor is items divided by buckets. When it gets too high, real tables double their buckets to keep chains short.' },
      { t: 'Lookups skip the rest', d: 'get hashes the key again and searches only that one bucket, never the others.' }
    ],
    read: [
      { c: 'gold', t: 'Gold row glow and gold bucket number: the bucket the current key hashes to' },
      { c: 'gold', t: 'Gold raised key: the key just inserted' },
      { c: 'red', t: 'Red raised key: a key being compared during a collision or a lookup' },
      { c: 'slate', t: 'Slate blue key: the key the lookup found' },
      { c: 'muted', t: 'Dark blocks on the left: bucket numbers. Arrows chain the keys that share a bucket.' }
    ],
    walk: [
      'Seven empty buckets appear. The text above shows each hash: the sum of the key\'s character codes, mod 7.',
      'cat goes to bucket 4, dog to bucket 6 and emu to bucket 5.',
      'fox also hashes to bucket 4. That is a collision: fox is compared with cat, then chained after it.',
      'owl, ant, bee and yak follow, and bee collides with dog in bucket 6. The load factor ends at 8/7 = 1.14.',
      'Then get("owl") hashes again, goes straight to bucket 2, and finds owl on the first comparison.'
    ],
    try: [
      'Change Buckets to 5. fox, owl and ant now share bucket 3, and finding owl takes two comparisons.',
      'Add act to Keys to insert. It has the same letters as cat, so this simple hash always puts them in the same bucket.',
      'Set Then look up to cow, which was never inserted. The lookup checks only bucket 0, finds it empty, and reports the key is missing.'
    ],
    complexity: [
      ['Insert (average)', 'O(1)'],
      ['Lookup (average)', 'O(1)'],
      ['Lookup (worst: every key in one bucket)', 'O(n)'],
      ['Resize and re-insert everything (rare)', 'O(n)']
    ],
    pitfalls: [
      'Expecting order. A hash table does not keep keys sorted; sort the keys or use a tree-based map when order matters.',
      'Changing a key after inserting it. Its hash changes and the table looks in the wrong bucket. That is why Python lists cannot be dict keys.',
      'Trusting a weak hash. Summing characters makes anagrams collide every time; real hash functions mix the bits.'
    ],
    quiz: [
      { q: 'What does hash(key) % number_of_buckets give you?', options: ['The key in sorted order', 'The bucket index where the key belongs', 'The number of collisions', 'The load factor'], a: 1, why: 'The remainder is always between 0 and buckets - 1, so it works as an array index.' },
      { q: 'Two different keys land in the same bucket. What is that called?', options: ['A collision', 'A resize', 'A rehash error', 'An overflow'], a: 0, why: 'A collision is two keys mapping to one bucket; chaining stores both.' },
      { q: 'A table holds 8 keys in 4 buckets. What is its load factor?', options: ['0.5', '4', '2', '32'], a: 2, why: 'Load factor is items divided by buckets: 8 / 4 = 2.' },
      { q: 'When can a lookup become O(n)?', options: ['When the key is a string', 'When the table is empty', 'Never', 'When most keys pile into the same bucket'], a: 3, why: 'Then the lookup has to walk a chain that holds almost every key.' }
    ]
  },

  bst: {
    tldr: 'A binary search tree keeps smaller values to the left and larger values to the right of every node, so a search can skip a whole subtree at each step.',
    analogy: 'Like a game of higher or lower: each answer tells you which way to go, and you never look at the other side again.',
    ideas: [
      { t: 'Left smaller, right larger', d: 'For every node, all values in its left subtree are smaller and all values in its right subtree are larger.' },
      { t: 'Search follows one path', d: 'Compare with the node, go left or right, and repeat. The cost is the height of the tree.' },
      { t: 'Shape depends on insert order', d: 'A balanced tree has height about log n. Inserting values already in order makes a long chain with height n.' },
      { t: 'In-order gives sorted output', d: 'Visiting the left subtree, then the node, then the right subtree lists every value in increasing order.' }
    ],
    read: [
      { c: 'red', t: 'Red glowing ball: the node being compared with the value' },
      { c: 'gold', t: 'Gold ball: the node just inserted, or the node being visited right now' },
      { c: 'slate', t: 'Slate blue balls: nodes already visited, or the value found' },
      { c: 'muted', t: 'Darker balls: the path taken so far. Edges between highlighted nodes turn thick and slate blue.' },
      { c: 'ink', t: 'The root sits at the back; each level down comes closer to you' }
    ],
    walk: [
      '50 becomes the root. Each later value starts at the root and goes left if smaller or right if larger.',
      '30 goes left of 50 and 70 goes right. 20, 40, 60 and 80 fill the next level.',
      '35 goes left of 40, 45 goes right of 40, and 65 goes right of 60.',
      'The search for 45 starts at 50: 45 is smaller, so it goes left to 30.',
      '45 is larger than 30, so it goes right to 40, then right again to 45, which turns slate blue after 4 comparisons.'
    ],
    try: [
      'Change Then run to In-order traversal. The Output line lists every value in sorted order.',
      'Set Insert in order to 10 20 30 40 50 and Search for to 50. Every node goes right, so the tree is a chain and the search takes 5 comparisons.',
      'Pick Level-order (BFS) and watch the Queue line: nodes are visited level by level, starting from the root.'
    ],
    complexity: [
      ['Search or insert (balanced)', 'O(log n)'],
      ['Search or insert (chain-shaped)', 'O(n)'],
      ['Any full traversal', 'O(n)']
    ],
    pitfalls: [
      'Checking only direct children when validating a BST. Every value in the left subtree must be smaller, not just the left child.',
      'Assuming O(log n) always. Sorted inserts build a chain; use a self-balancing tree such as AVL or red-black when order is not random.',
      'Mixing up traversal orders. In-order is left, node, right; pre-order puts the node first; post-order puts it last.'
    ],
    quiz: [
      { q: 'You are searching for 25 and the current node is 40. Where do you go?', options: ['To the right child', 'To the left child', 'Back to the root', 'Stop: 25 is missing'], a: 1, why: '25 is smaller than 40, and smaller values live in the left subtree.' },
      { q: 'Which traversal lists a BST\'s values in sorted order?', options: ['Pre-order', 'Post-order', 'In-order', 'Level-order'], a: 2, why: 'Left subtree, then node, then right subtree visits smaller values before larger ones.' },
      { q: 'You insert 1, 2, 3, 4, 5 in that order. What does the tree look like?', options: ['A chain leaning right, height 5', 'A perfectly balanced tree', 'A chain leaning left', 'A tree with 5 at the root'], a: 0, why: 'Each new value is larger than everything so far, so it always goes right.' },
      { q: 'What does a search cost in a balanced BST with n nodes?', options: ['O(1)', 'O(n)', 'O(n log n)', 'O(log n)'], a: 3, why: 'A balanced tree has height about log n, and a search follows one path from root to leaf.' }
    ]
  },

  heap: {
    tldr: 'A min-heap is a tree stored in an array where every parent is no larger than its children, so the smallest item is always on top and push and pop cost O(log n).',
    analogy: 'Like an emergency room: patients do not leave in arrival order. The most urgent one is always seen next, and each new arrival quickly finds their place.',
    ideas: [
      { t: 'One simple rule', d: 'Each parent is less than or equal to its children. Siblings can be in any order.' },
      { t: 'Stored as an array', d: 'The children of index i sit at 2i + 1 and 2i + 2, and its parent at (i - 1) // 2. No pointers needed.' },
      { t: 'Push sifts up', d: 'A new item goes at the end, then swaps with its parent while the parent is bigger.' },
      { t: 'Pop sifts down', d: 'Take the root, move the last item to the top, then swap it with its smaller child until the rule holds again.' }
    ],
    read: [
      { c: 'red', t: 'Red glowing items: the ones being compared, a parent or a pair of children' },
      { c: 'gold', t: 'Gold glowing item: the value moving up or down' },
      { c: 'slate', t: 'Slate blue: an item that has settled, or the minimum about to be popped. The Popped list is slate too.' },
      { c: 'muted', t: 'The same values appear twice: as a tree at the back and as the array row in front, with index numbers' }
    ],
    walk: [
      '9 is pushed first. 4 is added at the end, is smaller than its parent 9, and swaps up to the root.',
      '1 arrives later, swaps past 9 and then past 4, and becomes the new root.',
      '2 climbs above 7, and 3 climbs past 9 and 4. After all pushes the array is 1, 3, 2, 4, 8, 7, 6, 9.',
      'The first pop takes 1 from the root, moves 9 to the top, and sifts 9 down past 2 and then 6.',
      'The second pop takes 2 the same way, sifting 9 down past 3 and 4. The Popped list shows 1, 2: smallest first.'
    ],
    try: [
      'Set Then pop to 8, the number of pushed values. They come out in sorted order, which is how heap sort works.',
      'Set Push in order to 1 2 3 4 5 6 7. Each new value is already at least as big as its parent, so nothing moves.',
      'Set Push in order to 7 6 5 4 3 2 1. Each new value is the smallest so far and climbs all the way to the root.'
    ],
    complexity: [
      ['Peek at the minimum', 'O(1)'],
      ['Push', 'O(log n)'],
      ['Pop the minimum', 'O(log n)'],
      ['Build from n items at once', 'O(n)']
    ],
    pitfalls: [
      'Expecting the array to be sorted. Only the root is guaranteed to be the smallest; the rest is only partly ordered.',
      'Searching a heap for a value. Finding an arbitrary item is O(n); a heap is only fast at the minimum.',
      'Needing a max-heap when the library gives you a min-heap. Reverse the comparison (easy in JavaScript and Java), or push negated values and negate them again when you pop (the usual trick with Python heapq).'
    ],
    quiz: [
      { q: 'In a min-heap, where is the smallest value?', options: ['At the last index', 'At the root, index 0', 'In the middle', 'It could be anywhere'], a: 1, why: 'Every parent is no larger than its children, so the root is no larger than anything.' },
      { q: 'In the array form, what are the children of index 2?', options: ['3 and 4', '4 and 5', '5 and 6', '1 and 3'], a: 2, why: 'Children of i are at 2i + 1 and 2i + 2, which is 5 and 6.' },
      { q: 'After the root is popped, which item moves to the top before sifting down?', options: ['The last item in the array', 'The smaller child of the root', 'The largest item', 'A new empty slot'], a: 0, why: 'Moving the last item keeps the tree complete; sifting down then fixes the order.' },
      { q: 'What does pushing one item cost in a heap of n items?', options: ['O(1)', 'O(n)', 'O(n log n)', 'O(log n)'], a: 3, why: 'The new item climbs at most the height of the tree, which is about log n.' }
    ]
  },

  'bfs-dfs': {
    tldr: 'Breadth-first search explores a graph level by level with a queue and finds fewest-edge paths, while depth-first search dives down one branch with a stack before backing up.',
    analogy: 'BFS is like ripples spreading from a stone dropped in a pond. DFS is like exploring a maze by following one corridor to its end before going back to try the next turn.',
    ideas: [
      { t: 'A queue makes BFS', d: 'The oldest discovered node is visited next, so every node one edge away comes before any node two edges away.' },
      { t: 'A stack makes DFS', d: 'The newest discovered node is visited next, so the search keeps going deeper before it tries siblings.' },
      { t: 'Track what you have seen', d: 'Without a seen set, cycles in the graph would make the search loop forever.' },
      { t: 'Both cover everything once', d: 'Each node and edge is handled a constant number of times, so both cost O(V + E).' }
    ],
    read: [
      { c: 'gold', t: 'Gold raised ball: the node being visited right now' },
      { c: 'gold', t: 'Ball with a gold ring: discovered and waiting in the queue or stack' },
      { c: 'slate', t: 'Slate blue balls: nodes already visited. Thick slate edges show how each node was first reached.' },
      { c: 'red', t: 'Red edge: the edge to a neighbour being checked' },
      { c: 'ink', t: 'Text above the stage: the queue or stack contents, and the visit order so far' }
    ],
    walk: [
      'A goes into the queue and is marked seen.',
      'A is taken from the queue and visited. Its neighbours B, C and H are new, so each gets a gold ring and joins the back of the queue.',
      'B is visited next and adds D. C adds E. H finds nothing new.',
      'D adds F and G, and E adds I. The rest are visited in queue order.',
      'The order is A, B, C, H, D, E, F, G, I: every node one edge from A came before any node two edges away.'
    ],
    try: [
      'Switch Algorithm to Depth-first (stack). From A the order becomes A, B, D, C, E, G, F, I, H: it dives deep before backing up.',
      'Set Start node to I. The search now spreads out from I, and the slate edges form a different tree.',
      'In depth-first mode, watch for "already visited, skip it": a node can be pushed twice, and the extra copy is skipped when popped.'
    ],
    complexity: [
      ['BFS or DFS on V nodes and E edges', 'O(V + E)'],
      ['Extra memory (queue or stack, plus seen set)', 'O(V)']
    ],
    pitfalls: [
      'In BFS, marking a node seen when you pop it instead of when you add it. The same node can then sit in the queue many times.',
      'Using DFS for shortest paths. DFS finds a path, not the one with the fewest edges; use BFS for that.',
      'Deep recursion in DFS. A long chain of nodes can overflow the call stack; use an explicit stack for big graphs.'
    ],
    quiz: [
      { q: 'Which structure does BFS use to decide what to visit next?', options: ['A stack', 'A queue', 'A heap', 'A hash table'], a: 1, why: 'A queue hands back the oldest discovered node, which keeps the search level by level.' },
      { q: 'In an unweighted graph, which search finds the path with the fewest edges?', options: ['BFS', 'DFS', 'Both always do', 'Neither'], a: 0, why: 'BFS reaches every node at distance 1 before distance 2, so the first path found is the shortest.' },
      { q: 'Why keep a seen set?', options: ['To sort the nodes', 'To count the edges', 'To avoid visiting nodes again and looping on cycles', 'To pick the start node'], a: 2, why: 'Graphs can have cycles, and without it the search would revisit nodes forever.' },
      { q: 'What is the time cost of BFS on V nodes and E edges?', options: ['O(V²) always', 'O(log V)', 'O(E log V)', 'O(V + E)'], a: 3, why: 'Each node is visited once and each edge is checked a constant number of times.' }
    ]
  },

  dijkstra: {
    tldr: 'Dijkstra\'s algorithm finds the cheapest route from one node to every other in a graph with non-negative edge weights by always settling the closest unfinished node next.',
    analogy: 'Like water poured at the start spreading through pipes of different lengths: it reaches nearby spots first, and once it reaches a spot, no later route gets there sooner.',
    ideas: [
      { t: 'Tentative distances', d: 'Every node starts at infinity except the start, at 0. A distance only ever goes down.' },
      { t: 'Settle the closest', d: 'A priority queue hands back the unsettled node with the smallest distance. That distance is now final.' },
      { t: 'Relax each edge', d: 'For each neighbour, if the distance to u plus the edge weight beats its current distance, update it and remember u as prev.' },
      { t: 'No negative weights', d: 'The method relies on paths never getting cheaper as they get longer. Negative edges break that.' }
    ],
    read: [
      { c: 'gold', t: 'Gold raised ball: the node being settled now' },
      { c: 'slate', t: 'Slate blue balls: settled nodes whose distance is final' },
      { c: 'red', t: 'Red edge and red weight: the edge being relaxed' },
      { c: 'slate', t: 'Thick slate blue edges: the best known way into each node; at the end, only the shortest path' },
      { c: 'ink', t: 'Number above each ball: its current distance, or ∞ if not reached yet' }
    ],
    walk: [
      'A starts at 0 and every other node at ∞. A is settled first and its neighbours get distances: B = 4 and C = 2.',
      'C is closest, so it is settled next. Through C, B drops from 4 to 3, D becomes 10 and F becomes 12.',
      'B is settled at 3 and improves D to 8. The old queue entry (4, B) is later skipped as stale.',
      'D is settled at 8 and gives E = 10. E is settled and gives G = 13. F, settled at 12, cannot improve G.',
      'The final path lights up: A → C → B → D → E → G, total cost 13.'
    ],
    try: [
      'Set To to F. The best route is A → C → F with cost 12, cheaper than going through D.',
      'Set From to G and To to A. Edges work both ways here, so the cost is 13 along the same path in reverse.',
      'Step back and forth around the moment C is settled and watch the number above B drop from 4 to 3.'
    ],
    complexity: [
      ['With a binary heap', 'O((V + E) log V)'],
      ['With a plain array scan (dense graphs)', 'O(V²)'],
      ['Extra memory', 'O(V + E)']
    ],
    pitfalls: [
      'Using it with negative edge weights. A settled distance could later get a cheaper route; use Bellman-Ford instead.',
      'Not skipping stale queue entries. When a node is pushed again with a better distance, ignore its older copies when they come out.',
      'Forgetting to record prev. Without it you know the shortest distance but cannot rebuild the actual path.'
    ],
    quiz: [
      { q: 'Which node does Dijkstra settle next?', options: ['The one added to the queue first', 'The unsettled node with the smallest known distance', 'The node with the most edges', 'A random neighbour'], a: 1, why: 'With non-negative weights, no other route can reach the closest node more cheaply.' },
      { q: 'The distance to u is 5, edge u → v weighs 3, and v currently has 10. What happens?', options: ['v becomes 8 and prev[v] = u', 'Nothing: 10 is kept', 'v becomes 3', 'v becomes 15'], a: 0, why: '5 + 3 = 8 beats 10, so v is updated and remembers u as the way in.' },
      { q: 'What kind of edge breaks Dijkstra?', options: ['Very large weights', 'Edges with weight 0', 'Negative weights', 'Edges that form a cycle'], a: 2, why: 'A negative edge could make a longer path cheaper after a node was already settled.' },
      { q: 'In the default graph, why does B end at 3 and not 4?', options: ['B is settled first', 'A → B weighs 3', 'The heap rounds down', 'Going A → C → B costs 2 + 1 = 3'], a: 3, why: 'The direct edge costs 4, but the route through C is cheaper.' }
    ]
  },

  'dynamic-programming': {
    tldr: 'Dynamic programming solves a big problem by filling a table with answers to smaller overlapping problems, computing each one once. Here it finds the longest common subsequence of two strings.',
    analogy: 'Like filling in a multiplication table: each cell is quick to work out from cells you already filled, so you never redo earlier work.',
    ideas: [
      { t: 'Define each cell', d: 'dp[i][j] is the length of the longest common subsequence of the first i letters of A and the first j letters of B.' },
      { t: 'Match: go diagonal', d: 'If the two letters match, the cell is the diagonal cell (above and to the left) plus 1.' },
      { t: 'No match: take the max', d: 'Otherwise take the larger of the cell above and the cell to the left, which means dropping a letter from one string.' },
      { t: 'Walk back for the answer', d: 'From the bottom-right cell, step diagonally on matches and toward the larger neighbour otherwise to read one answer.' }
    ],
    read: [
      { c: 'gold', t: 'Gold glowing cell: the cell being filled now' },
      { c: 'red', t: 'Red glowing cells: the cells its value depends on' },
      { c: 'slate', t: 'Slate blue cells: the path walked back from the final answer' },
      { c: 'muted', t: 'Flat dark tiles: cells not filled yet. Taller blocks hold bigger values.' },
      { c: 'ink', t: 'Letters of String A run down the side; letters of String B run across the top' }
    ],
    walk: [
      'Row 0 and column 0 fill with 0: an empty string shares nothing with anything.',
      'Cells fill row by row. When the row letter from A matches the column letter from B, the cell takes the diagonal value plus 1.',
      'When the letters differ, the cells above and to the left light up red and the new cell copies the larger one.',
      'The blocks grow taller toward the bottom-right corner, which ends at 4.',
      'The walk back from the corner turns its path slate blue and spells out "BCBA", length 4.'
    ],
    try: [
      'Set String A and String B to the same word, such as ABCD. Every diagonal cell is a match and the answer is the whole word.',
      'Use strings with no shared letters, such as AAA and BBB. Every cell stays 0, the blocks stay low, and the answer is empty.',
      'Make both strings 10 letters long and watch the step count: it grows with the product of the two lengths.'
    ],
    complexity: [
      ['Fill the table', 'O(m · n)'],
      ['Table memory', 'O(m · n)'],
      ['Plain recursion without saving answers', 'O(2^(m + n))'],
      ['Length only, keeping two rows', 'O(min(m, n)) memory']
    ],
    pitfalls: [
      'Skipping the state definition. Write in words what dp[i][j] means before coding; most DP bugs come from a fuzzy definition.',
      'Off-by-one indexes. The table has an extra row and column for empty prefixes, so dp[i][j] compares A[i-1] with B[j-1].',
      'Confusing subsequence with substring. A subsequence may skip letters but keeps their order; a substring must be contiguous.'
    ],
    quiz: [
      { q: 'A[i-1] equals B[j-1]. What goes in dp[i][j]?', options: ['The max of above and left', 'dp[i-1][j-1] + 1', '0', 'dp[i][j-1]'], a: 1, why: 'A matching letter extends the best answer for both shorter prefixes by one.' },
      { q: 'Why does the table beat plain recursion here?', options: ['It sorts the strings first', 'It skips half the letters', 'It stores each subproblem answer so it is computed only once', 'It uses recursion'], a: 2, why: 'Plain recursion solves the same prefixes again and again; the table solves each once.' },
      { q: 'Which of these is a subsequence of "ABCBDAB"?', options: ['BDA', 'DCB', 'BAD', 'CAD'], a: 0, why: 'B, D and A appear in that order, at indices 1, 4 and 5.' },
      { q: 'For strings of lengths m and n, how long does filling the table take?', options: ['O(m + n)', 'O(2^(m + n))', 'O(log(m · n))', 'O(m · n)'], a: 3, why: 'There are about m times n cells, and each one takes constant time.' }
    ]
  },

  backtracking: {
    tldr: 'Backtracking builds a solution one choice at a time, and as soon as a choice breaks a rule it undoes it and tries the next option, which cuts out huge parts of the search.',
    analogy: 'Like solving a maze by walking forward and, at a dead end, stepping back to the last junction to try a different turn.',
    ideas: [
      { t: 'Choose, explore, undo', d: 'Place a queen, move on to the next row, and if nothing works there, remove the queen and try the next column.' },
      { t: 'Prune early', d: 'A square attacked by an earlier queen is skipped at once, so whole branches of the search are never explored.' },
      { t: 'One queen per row', d: 'Two queens in a row would attack each other, so each row gets exactly one. That alone shrinks the search a lot.' },
      { t: 'Recursion remembers the place', d: 'Each call handles one row. Returning from a call is how the search backs up to the row above.' }
    ],
    read: [
      { c: 'gold', t: 'Gold square and raised gold queen: the square being tried' },
      { c: 'slate', t: 'Slate blue queens: queens already placed' },
      { c: 'red', t: 'Red queen and red dashed line: the earlier queen that attacks the tried square' },
      { c: 'red', t: 'Red square: a queen just removed while backing up' },
      { c: 'muted', t: 'Dark queen on a gold square: the tried square is attacked, so it is skipped' }
    ],
    walk: [
      'Row 0: column 0 is safe, so a queen is placed there.',
      'Row 1: columns 0 and 1 are attacked by that queen, shown by a red dashed line. Column 2 is safe.',
      'Row 2: columns 0 to 3 are all attacked; column 4 is safe.',
      'Rows 3 and 4 find safe squares at columns 1 and 3.',
      'All five rows have a queen, so Solutions found becomes 1. On a 5 by 5 board no queen had to be removed.'
    ],
    try: [
      'Set Board size to 4. Row 2 has no safe square, so the queen in row 1 is removed, its square flashes red, and the search backs up.',
      'Set Find to All solutions and Board size to 6. The search finds 4 solutions and keeps backing up after each one.',
      'Set Board size to 8 and read the final caption: the squares tried are a tiny fraction of the 8^8, about 16.8 million, boards brute force would check.'
    ],
    complexity: [
      ['N-Queens, all solutions (roughly)', 'O(n!)'],
      ['All subsets of n items', 'O(n · 2ⁿ)'],
      ['All orderings of n items', 'O(n · n!)']
    ],
    pitfalls: [
      'Forgetting to undo. If you do not remove the queen, or pop the item, after the recursive call, later branches see stale choices.',
      'Checking rules too late. Test each choice as you make it, not only when the board is full, or you lose the benefit of pruning.',
      'Saving a reference instead of a copy. When you record a solution, copy the current list, since it keeps changing.'
    ],
    quiz: [
      { q: 'What does backtracking do when a partial solution cannot work?', options: ['Starts over from scratch', 'Undoes the last choice and tries the next option', 'Keeps going anyway', 'Stops the whole search'], a: 1, why: 'It steps back one decision and continues from there, keeping all earlier choices.' },
      { q: 'Why place exactly one queen in each row?', options: ['It looks tidier', 'Chess rules say so', 'Two queens in one row would attack each other, so this cuts choices without losing answers', 'It makes the board smaller'], a: 2, why: 'Every valid answer has one queen per row anyway, so nothing is lost.' },
      { q: 'What is pruning?', options: ['Skipping a choice as soon as it breaks a rule, so its whole branch is never explored', 'Removing solutions after they are found', 'Sorting the choices first', 'Running the search in parallel'], a: 0, why: 'Cutting a bad branch early saves all the work below it.' },
      { q: 'In solve, what happens right after solve(row + 1) returns without finding a solution?', options: ['The board is printed', 'The row is skipped', 'A second queen is added to the row', 'The queen is removed and the next column is tried'], a: 3, why: 'That is the undo step: it frees the square so the next column can be tried.' }
    ]
  }
};
