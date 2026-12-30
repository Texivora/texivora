export type PotteryClass = {
  id: string;
  title: string;
  date: string;
  price: string;
};

export const potteryClasses: PotteryClass[] = [
  { id: 'bowl', title: 'First bowls', date: 'Jan 16', price: '$65' },
  { id: 'vase', title: 'Tall forms', date: 'Jan 23', price: '$80' },
  { id: 'mug', title: 'Mugs and handles', date: 'Jan 30', price: '$75' },
];
